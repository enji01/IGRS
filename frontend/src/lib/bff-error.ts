export interface BffErrorState {
  message: string;
  code?: string;
  fieldErrors: Record<string, string[]>;
  retryAfter?: string | null;
}

export async function parseBffError(response: Response): Promise<BffErrorState> {
  const retryAfter = response.headers.get("retry-after");

  try {
    const payload = (await response.json()) as {
      message?: string;
      code?: string;
      errors?: Record<string, string[]>;
    };

    const baseMessage =
      payload.message ?? "Permintaan tidak dapat diproses. Silakan coba lagi.";

    return {
      message:
        response.status === 429 && retryAfter
          ? `${baseMessage} (Coba lagi dalam ${retryAfter} detik.)`
          : baseMessage,
      code: payload.code,
      fieldErrors: payload.errors ?? {},
      retryAfter,
    };
  } catch {
    return {
      message: "Terjadi gangguan jaringan atau respons server tidak valid.",
      fieldErrors: {},
      retryAfter,
    };
  }
}
