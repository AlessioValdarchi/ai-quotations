import { auth, signOut } from "../auth";

export default async function Home() {
  const session = await auth();
  const user = session?.user;
  return (
    <main style={{ padding: "2rem", fontFamily: "system-ui" }}>
      <h1>AI Quotations Dashboard</h1>
      {user ? (
        <>
          <p>
            Accesso come <strong>{user.name}</strong> — ruolo{" "}
            <strong>{user.ruolo}</strong>
          </p>
          {user.ruolo === "admin" ? (
            <p>
              <a href="/admin">Amministrazione</a>
            </p>
          ) : null}
          <form
            action={async () => {
              "use server";
              await signOut({ redirectTo: "/login" });
            }}
          >
            <button type="submit">Esci</button>
          </form>
        </>
      ) : (
        <p>Non autenticato.</p>
      )}
    </main>
  );
}
