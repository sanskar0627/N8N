"use client";

const isLocalAddress = () =>
  /^(localhost|127\.|\[::1\]|.*\.local$)/.test(window.location.hostname);

export const LocalAddressNote = ({ service }: { service: string }) =>
  isLocalAddress() ? (
    <p className="text-sm text-amber-700">
      {service} can&apos;t reach {window.location.host}, because it only exists
      on your computer. Use the public address of your app.
    </p>
  ) : null;
