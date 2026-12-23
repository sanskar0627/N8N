const BROWSERS: Array<[RegExp, string]> = [
  [/Edg(e|A|iOS)?\//, "Edge"],
  [/OPR\/|Opera/, "Opera"],
  [/SamsungBrowser\//, "Samsung Internet"],
  [/Firefox\/|FxiOS\//, "Firefox"],
  [/Chrome\/|CriOS\//, "Chrome"],
  [/Safari\//, "Safari"],
];

const SYSTEMS: Array<[RegExp, string]> = [
  [/iPhone/, "iPhone"],
  [/iPad/, "iPad"],
  [/Android/, "Android"],
  [/Windows/, "Windows"],
  [/CrOS/, "ChromeOS"],
  [/Macintosh|Mac OS X/, "Mac"],
  [/Linux/, "Linux"],
];

const find = (rules: Array<[RegExp, string]>, userAgent: string) =>
  rules.find(([pattern]) => pattern.test(userAgent))?.[1];

export const describeDevice = (userAgent: string | null | undefined) => {
  const text = userAgent ?? "";
  const browser = find(BROWSERS, text);
  const system = find(SYSTEMS, text);
  return {
    label:
      browser && system
        ? `${browser} on ${system}`
        : (browser ?? system ?? "Unknown device"),
    isPhone: /iPhone|iPad|Android|Mobile/.test(text),
  };
};
