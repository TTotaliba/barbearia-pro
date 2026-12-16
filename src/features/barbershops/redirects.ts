/** Builds auth redirect URLs only from the server-received application request. */
export function passwordSetupRedirect(requestUrl: string): string {
  const url = new URL(requestUrl);
  const localHttp = url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname);
  if (url.protocol !== "https:" && !localHttp) throw new Error("Origem da aplicação inválida.");
  return `${url.origin}/definir-senha`;
}
