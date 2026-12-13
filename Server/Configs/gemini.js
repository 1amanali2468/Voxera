const CANDIDATE_MODELS = [
  "gemini-3.1-flash-lite-preview",
  "gemini-3.1-flash-lite",
  "gemini-3.5-flash",
];

const EMBEDDING_MODELS = ["gemini-embedding-001", "text-embedding-004"];

export const generateGeminiResponse = async ({
  prompt,
  contents,
  systemInstruction,
  tools,
  apikey,
  user,
}) => {
  if (!apikey) throw new Error("Gemini API key missing");

  const payload = {
    contents: contents || [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: {
      maxOutputTokens: 150,
      temperature: 0.5,
      thinkingConfig: { thinkingBudget: 0 },
    },
  };
  if (systemInstruction) {
    payload.systemInstruction = { parts: [{ text: systemInstruction }] };
  }
  if (tools?.length) {
    payload.tools = [{ functionDeclarations: tools }];
  }

  let lastError = null;

  for (const model of CANDIDATE_MODELS) {
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apikey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          user.geminiStatus = "invalid";
          await user.save();
        } else if (response.status === 429) {
          user.geminiStatus = "quota_exceeded";
          await user.save();
        }

        const errText = await response.text();
        lastError = new Error(errText);
        if ([503, 500, 404].includes(response.status)) continue;
        throw lastError;
      }

      if (user.geminiStatus !== "active") {
        user.geminiStatus = "active";
        await user.save();
      }

      const data = await response.json();
      const parts = data.candidates?.[0]?.content?.parts || [];
      const functionCall = parts.find((p) => p.functionCall)?.functionCall || null;
      const text = parts.map((p) => p.text || "").join("").trim();

      if (!text && !functionCall) continue;
      return { text, functionCall };
    } catch (error) {
      lastError = error;
      if (error.message?.includes("quota") || error.message?.includes("API key")) {
        throw error;
      }
    }
  }

  console.error("All candidate Gemini models failed:", lastError?.message);
  throw new Error("AI service temporarily busy. Please try again.");
};

export const generateEmbedding = async ({ text, apikey }) => {
  if (!apikey || !text) return null;

  for (const model of EMBEDDING_MODELS) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:embedContent?key=${apikey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: `models/${model}`,
            content: { parts: [{ text }] },
          }),
        }
      );
      if (!res.ok) continue;
      const data = await res.json();
      const values = data.embedding?.values;
      if (Array.isArray(values) && values.length) return values;
    } catch {
      continue;
    }
  }
  return null;
};
