const CANDIDATE_MODELS = [
  "gemini-3.1-flash-lite-preview",
  "gemini-3.1-flash-lite",
  "gemini-3.5-flash",
];

export const generateGeminiResponse = async ({
  prompt, apikey, user
}) => {
  if (!apikey) {
    throw new Error("Gemini API key missing");
  }

  let lastError = null;

  for (const model of CANDIDATE_MODELS) {
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apikey}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: prompt,
                  },
                ],
              },
            ],
            generationConfig: {
              maxOutputTokens: 60,
              temperature: 0.5,
              thinkingConfig: { thinkingBudget: 0 },
            },
          }),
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
        console.warn(`Gemini model ${model} returned status ${response.status}:`, errText);
        lastError = new Error(errText);

        // If high demand (503), service error (500), or not found (404), fallback to next model
        if (response.status === 503 || response.status === 500 || response.status === 404) {
          continue;
        }

        throw lastError;
      }

      user.geminiStatus = "active";
      await user.save();

      const data = await response.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;

      if (!text) {
        console.warn(`Gemini model ${model} returned empty response, trying next model`);
        continue;
      }

      return text.trim();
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