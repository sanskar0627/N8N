const TOKEN = /[MCL]|-?\d+(?:\.\d+)?(?:e-?\d+)?/g;

const writeTenths = (tenths: number) =>
  String(tenths / 10).replace(/^(-?)0\./, "$1.");

const join = (values: number[]) =>
  values.map(writeTenths).reduce((path, value) => {
    const needsSpace = path !== "" && !value.startsWith("-");
    return `${path}${needsSpace ? " " : ""}${value}`;
  }, "");

export const compactPath = (path: string) => {
  const tokens = path.match(TOKEN) ?? [];
  let x = 0;
  let y = 0;
  let previous = "";
  let result = "";

  for (let index = 0; index < tokens.length; ) {
    const command = tokens[index];
    const count = command === "C" ? 6 : 2;
    const numbers = tokens
      .slice(index + 1, index + 1 + count)
      .map((value) => Math.round(Number(Number(value).toFixed(1)) * 10));
    if (!/^[MCL]$/.test(command) || numbers.length !== count) {
      throw new Error(`Can't shorten the path at "${command}"`);
    }
    const written = join(
      numbers.map((value, at) => value - (at % 2 === 0 ? x : y)),
    );
    const isRepeated = command === previous && command !== "M";
    if (isRepeated) result += written.startsWith("-") ? "" : " ";
    else result += command.toLowerCase();
    result += written;
    previous = command;
    [x, y] = numbers.slice(-2);
    index += 1 + count;
  }
  return result;
};
