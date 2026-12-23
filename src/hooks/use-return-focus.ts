import { useRef } from "react";

type FocusHandler = (event: Event) => void;

export const useReturnFocus = ({
  onOpenAutoFocus,
  onCloseAutoFocus,
}: {
  onOpenAutoFocus?: FocusHandler;
  onCloseAutoFocus?: FocusHandler;
}) => {
  const opener = useRef<Element | null>(null);

  return {
    onOpenAutoFocus: (event: Event) => {
      opener.current = document.activeElement;
      onOpenAutoFocus?.(event);
    },
    onCloseAutoFocus: (event: Event) => {
      onCloseAutoFocus?.(event);
      const element = opener.current;
      if (
        event.defaultPrevented ||
        !(element instanceof HTMLElement) ||
        !element.isConnected ||
        element === document.body
      ) {
        return;
      }
      event.preventDefault();
      element.focus();
    },
  };
};
