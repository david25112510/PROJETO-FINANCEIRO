export function calcularProgressoDivida(original: number, atual: number) {
  const reducao = Math.round((original - atual) * 100) / 100;
  const percentual = original > 0 ? (reducao / original) * 100 : 0;
  return { reducao, percentual, percentualBarra: Math.max(0, Math.min(100, percentual)) };
}
