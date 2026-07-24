import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { signIn } from "../../auth";

async function login(formData: FormData) {
  "use server";
  try {
    await signIn("credentials", {
      email: formData.get("email"),
      password: formData.get("password"),
      redirectTo: "/",
    });
  } catch (error) {
    // signIn lancia NEXT_REDIRECT in caso di successo (da rilanciare); solo AuthError =
    // credenziali errate → torna al login con messaggio.
    if (error instanceof AuthError) {
      redirect("/login?error=1");
    }
    throw error;
  }
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return (
    <main style={{ maxWidth: 360, margin: "4rem auto", fontFamily: "system-ui" }}>
      <h1>Accedi</h1>
      {error ? (
        <p role="alert" style={{ color: "#EF4444" }}>
          Credenziali non valide — controlla email e password.
        </p>
      ) : null}
      <form action={login} style={{ display: "grid", gap: "0.75rem" }}>
        <label>
          Email
          <input name="email" type="email" required autoComplete="username" style={{ width: "100%" }} />
        </label>
        <label>
          Password
          <input name="password" type="password" required autoComplete="current-password" style={{ width: "100%" }} />
        </label>
        <button type="submit">Accedi</button>
      </form>
    </main>
  );
}
