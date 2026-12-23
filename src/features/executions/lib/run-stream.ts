import {
  parseTriggerEvent,
  type TriggerEventMessage,
} from "@/features/triggers/lib/trigger-event";
import {
  applyRunEvent,
  initialRunState,
  parseRunEvent,
  type RunEvent,
  type RunState,
} from "./run-state";

type EventSourceLike = Pick<
  EventSource,
  "readyState" | "close" | "onopen" | "onmessage" | "onerror"
>;

type RunStreamOptions = {
  createSource?: (url: string) => EventSourceLike;
  schedule?: (callback: () => void, delay: number) => () => void;
};

const CLOSED = 2;
const RETRY_DELAYS = [1_000, 2_000, 5_000, 15_000, 30_000];

const scheduleTimeout = (callback: () => void, delay: number) => {
  const timer = setTimeout(callback, delay);
  return () => clearTimeout(timer);
};

export class RunStream {
  private state: RunState = initialRunState;
  private listeners = new Set<() => void>();
  private triggerListeners = new Set<(event: TriggerEventMessage) => void>();
  private source: EventSourceLike | null = null;
  private cancelRetry: (() => void) | null = null;
  private attempts = 0;
  private users = 0;
  private readonly url: string;
  private readonly createSource: (url: string) => EventSourceLike;
  private readonly schedule: NonNullable<RunStreamOptions["schedule"]>;

  constructor(workflowId: string, options: RunStreamOptions = {}) {
    this.url = `/api/workflows/${encodeURIComponent(workflowId)}/status`;
    this.createSource = options.createSource ?? ((url) => new EventSource(url));
    this.schedule = options.schedule ?? scheduleTimeout;
  }

  getState = () => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  onTriggerEvent = (listener: (event: TriggerEventMessage) => void) => {
    this.triggerListeners.add(listener);
    return () => {
      this.triggerListeners.delete(listener);
    };
  };

  dispatch = (event: RunEvent) => {
    const next = applyRunEvent(this.state, event);
    if (next === this.state) return;
    this.state = next;
    for (const listener of this.listeners) listener();
  };

  connect = () => {
    this.users++;
    if (this.users === 1) this.open();
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.users--;
      if (this.users === 0) this.close();
    };
  };

  wake = () => {
    if (this.users === 0) return;
    this.attempts = 0;
    if (!this.source) this.open();
  };

  private open() {
    this.cancelRetry?.();
    this.cancelRetry = null;

    const source = this.createSource(this.url);
    this.source = source;
    source.onopen = () => {
      this.attempts = 0;
    };
    source.onmessage = (message) => {
      const event = parseRunEvent(message.data);
      if (event) {
        this.dispatch(event);
        return;
      }
      const triggerEvent = parseTriggerEvent(message.data);
      if (!triggerEvent) return;
      for (const listener of this.triggerListeners) listener(triggerEvent);
    };
    source.onerror = () => {
      if (source.readyState !== CLOSED || this.source !== source) return;
      this.source = null;
      const delay = RETRY_DELAYS[this.attempts];
      if (delay === undefined) return;
      this.attempts++;
      this.cancelRetry = this.schedule(() => this.open(), delay);
    };
  }

  private close() {
    this.cancelRetry?.();
    this.cancelRetry = null;
    this.source?.close();
    this.source = null;
    this.attempts = 0;
  }
}

type VisibilitySource = Pick<
  Document,
  "visibilityState" | "addEventListener" | "removeEventListener"
>;

export const connectWhileVisible = (
  stream: Pick<RunStream, "connect" | "wake">,
  page: VisibilitySource,
) => {
  let release: (() => void) | null = null;

  const sync = () => {
    if (page.visibilityState === "visible") {
      release ??= stream.connect();
      stream.wake();
      return;
    }
    release?.();
    release = null;
  };

  sync();
  page.addEventListener("visibilitychange", sync);
  return () => {
    page.removeEventListener("visibilitychange", sync);
    release?.();
    release = null;
  };
};
