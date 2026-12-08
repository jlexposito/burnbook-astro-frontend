import { createSignal, Show } from "solid-js";

//Stores
import { updateTokens } from "@stores/apiStore";
import { type LoginResult } from "@utils/interfaces";

import { doLogin } from "@utils/api";

export default function LoginForm() {
  const [username, setUsername] = createSignal("");
  const [password, setPassword] = createSignal("");
  const [error, setError] = createSignal("");
  const [submitting, setSubmitting] = createSignal(false);

  const handleSubmit = (event: Event): void => {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    const res : Promise<LoginResult> = doLogin(username(), password());
    res
      .then((res) => {
        updateTokens(res.data);
        window.location.replace("/recipes/new");
      })
      .catch((reason) => {
        const status = reason?.response?.status;
        console.error("Login failed", status ?? reason?.message);
        setError(
          status === 401 || status === 400
            ? "Usuario o contraseña incorrectos."
            : "No se ha podido conectar con el servidor. Inténtalo de nuevo.",
        );
        setSubmitting(false);
      });
  };
  return (
    <>
      <form
        id="login"
        class="space-y-4 md:space-y-6"
        action="#"
        method="post"
        onsubmit={handleSubmit}
      >
        <div>
          <label
            for="username"
            class="mb-2 block cursor-pointer text-sm font-medium text-gray-900"
          >
            Usuario
          </label>
          <input
            type="text"
            name="username"
            id="username"
            autocomplete="username"
            class="focus:ring-primary-600 focus:border-primary-600 block w-full rounded-lg border border-gray-300 bg-gray-50 p-2.5 text-gray-900 sm:text-sm "
            placeholder="usuario"
            onInput={(e) => setUsername(e.currentTarget.value)}
            required
          />
        </div>
        <div>
          <label
            for="password"
            class="mb-2 block cursor-pointer text-sm font-medium text-gray-900"
          >
            Contraseña
          </label>
          <input
            type="password"
            name="password"
            id="password"
            autocomplete="current-password"
            placeholder="••••••••"
            class="focus:ring-primary-600 focus:border-primary-600 block w-full rounded-lg border border-gray-300 bg-gray-50 p-2.5 text-gray-900 sm:text-sm"
            onInput={(e) => setPassword(e.currentTarget.value)}
            required
          />
        </div>

        <Show when={error()}>
          <p class="errors" role="alert">
            {error()}
          </p>
        </Show>
        <button
          type="submit"
          disabled={submitting()}
          class="bk-accent bk-accent-hover border-bk-accent-dark w-full rounded-lg border px-5 py-2.5 text-center text-sm font-medium focus:outline-none focus:ring-4"
        >
          Entrar
        </button>
      </form>
    </>
  );
}
