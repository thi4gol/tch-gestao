// Senha temporária fácil de ditar: sem letras parecidas (0/O, 1/l/I).
const LETRAS = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz";
const NUMEROS = "23456789";
export function sugerirSenha(): string {
  const r = (s: string) => s[crypto.getRandomValues(new Uint32Array(1))[0] % s.length];
  return `Tch-${Array.from({ length: 6 }, () => r(LETRAS)).join("")}${r(NUMEROS)}${r(NUMEROS)}!`;
}
