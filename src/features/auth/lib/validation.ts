import type { FieldErrors, FieldValues, Resolver } from "react-hook-form";

export const EMAIL_PATTERN =
  /^(?:[A-Za-z0-9_'+-]+\.)*[A-Za-z0-9_'+-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$/;

const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;

export type LoginValues = { email: string; password: string };
export type SignupValues = LoginValues & { confirmPassword: string };

type Problems<Values> = Record<keyof Values, string | null>;

const findEmailProblem = (email: string) =>
  EMAIL_PATTERN.test(email) ? null : "Enter a valid email address";

const findNewPasswordProblem = (password: string) => {
  if (password.length < MIN_PASSWORD_LENGTH) return "Use at least 8 characters";
  if (password.length > MAX_PASSWORD_LENGTH) {
    return "Use at most 128 characters";
  }
  return null;
};

const findConfirmationProblem = ({
  password,
  confirmPassword,
}: SignupValues) => {
  if (!confirmPassword) return "Enter your password again";
  return password === confirmPassword ? null : "Passwords don't match";
};

export const checkLogin = (values: LoginValues): Problems<LoginValues> => ({
  email: findEmailProblem(values.email),
  password: values.password ? null : "Enter your password",
});

export const checkSignup = (values: SignupValues): Problems<SignupValues> => ({
  email: findEmailProblem(values.email),
  password: findNewPasswordProblem(values.password),
  confirmPassword: findConfirmationProblem(values),
});

export const resolveWith =
  <Values extends FieldValues>(
    check: (values: Values) => Problems<Values>,
  ): Resolver<Values> =>
  (values, _context, { fields }) => {
    const problems = Object.entries(check(values)).filter(
      ([, message]) => message,
    );
    if (problems.length === 0) return { values, errors: {} };
    const errors = Object.fromEntries(
      problems.map(([name, message]) => [
        name,
        {
          type: "invalid",
          message,
          ref: fields[name as keyof typeof fields]?.ref,
        },
      ]),
    );
    return { values: {}, errors: errors as FieldErrors<Values> };
  };
