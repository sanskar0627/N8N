import type { StepSetting } from "../automations/describe-step";

export const StepSettings = ({ settings }: { settings: StepSetting[] }) =>
  settings.length > 0 && (
    <dl className="max-w-2xl space-y-2 rounded-lg border bg-muted/40 p-3 text-sm">
      {settings.map(({ label, value, isText }) =>
        isText ? (
          <div key={label} className="space-y-1">
            <dt className="text-xs font-medium">{label}</dt>
            <dd className="font-mono text-xs leading-relaxed break-words whitespace-pre-wrap text-muted-foreground">
              {value}
            </dd>
          </div>
        ) : (
          <div key={label} className="flex flex-wrap gap-x-2 text-xs">
            <dt className="font-medium">{label}</dt>
            <dd className="min-w-0 break-words text-muted-foreground">
              {value}
            </dd>
          </div>
        ),
      )}
    </dl>
  );
