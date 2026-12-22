export async function api(
  path,
  { method = "GET", body, signal, timeoutMs = 15000 } = {},
) {
  const control = new AbortController();
  const abort = () => control.abort();
  if (signal?.aborted) control.abort();
  else signal?.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(abort, timeoutMs);
  try {
    const response = await fetch(`/api${path}`, {
      method,
      credentials: "same-origin",
      headers: body === undefined ? {} : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: control.signal,
    });
    const data = await response.json().catch((error) => {
      if (error.name === "AbortError") throw error;
      throw new Error(
        "Respons server bukan JSON yang dapat dibaca. Coba lagi.",
      );
    });
    if (!response.ok) {
      const error = Object.assign(
        new Error(data.error || "Permintaan belum berhasil."),
        { status: response.status, code: data.code },
      );
      if (
        response.status === 401 &&
        !path.startsWith("/auth/") &&
        path !== "/me" &&
        typeof window !== "undefined"
      )
        window.dispatchEvent(new Event("luma:logout"));
      throw error;
    }
    return data;
  } catch (error) {
    if (error.name === "AbortError") {
      if (signal?.aborted) throw error;
      throw new Error("Server terlalu lama merespons. Coba kirim ulang.");
    }
    if (error instanceof TypeError)
      throw new Error("Koneksi terputus. Periksa internetmu lalu coba lagi.");
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}

export async function apiUpload(
  path,
  formData,
  { method = "POST", timeoutMs = 120000 } = {},
) {
  const control = new AbortController();
  const timer = setTimeout(() => control.abort(), timeoutMs);
  try {
    const response = await fetch(`/api${path}`, {
      method,
      credentials: "same-origin",
      body: formData,
      signal: control.signal,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = Object.assign(
        new Error(data.error || "Upload belum berhasil."),
        { status: response.status, code: data.code },
      );
      throw error;
    }
    return data;
  } catch (error) {
    if (error.name === "AbortError")
      throw new Error("Upload terlalu lama. Coba lagi dengan file lebih kecil.");
    if (error instanceof TypeError)
      throw new Error("Koneksi terputus saat upload. Coba lagi.");
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
