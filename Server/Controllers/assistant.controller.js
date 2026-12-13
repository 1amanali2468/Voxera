import { generateGeminiResponse } from "../Configs/gemini.js";
import Knowledge from "../Models/knowledge.model.js";
import Lead from "../Models/lead.model.js";
import User from "../Models/user.model.js";
import { retrieveContext } from "../Utils/rag.js";

export const getAssistantConfig = async (req, res) => {
  try {
    const { userId } = req.params;
    const user = await User.findById(userId).select("-geminiApiKey");

    if (!user) {
      return res.status(404).json({ message: "failed to get user" });
    }
    return res.status(200).json({ message: "Assistant Config data ", user });
  } catch (error) {
    return res.status(500).json({ message: `Assistant config failed ${error}` });
  }
};

export const askAssistant = async (req, res) => {
  try {
    const { message, userId, currentPath, history } = req.body;

    if (!message || !userId) {
      return res.status(400).json({ message: "Message and userid are required" });
    }

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ message: "user is not found" });
    if (!user.geminiApiKey) {
      return res.status(404).json({ message: "gemini api key is not added" });
    }
    if (user.plan === "free" && user.totalMessages >= user.requestLimit) {
      return res.status(400).json({ message: "free limit reached" });
    }
    if (user.plan === "pro" && user.proExpiresAt && new Date(user.proExpiresAt) < new Date()) {
      user.plan = "free";
      User.updateOne({ _id: user._id }, { plan: "free" }).exec();
      return res.status(400).json({ message: "pro plan expired" });
    }

    // 1. RAG: fetch top relevant chunks if user synced website/FAQ knowledge
    const chunks = await Knowledge.find({ userId: user._id }).lean();
    const relevantContext = await retrieveContext({
      chunks,
      query: message,
      apikey: user.geminiApiKey,
    });

    // 2. Build system instruction + Gemini function declarations (tools)
    const hasNav = user.enableNavigation && user.pages?.length > 0;
    const pagesList = hasNav
      ? user.pages.map((p) => `${p.name} (${p.path}): ${(p.keywords || []).join(", ")}`).join("\n")
      : "None";

    const systemInstruction = [
      `You are ${user.assistantName}, a ${user.tone || "friendly"} voice assistant for ${user.businessName || "our website"} (${user.businessType || "business"}).`,
      `Business details: ${user.businessDescription || "helpful assistant"}.`,
      relevantContext.length ? `Relevant website knowledge:\n${relevantContext.join("\n---\n")}` : "",
      `Available pages:\n${pagesList}`,
      "Rules:\n- Respond in under 20 words\n- Fast, natural voice reply\n- Use navigate_to when user wants to open/view an available page\n- Use collect_lead when user shares name/email/phone for callback or inquiry",
    ]
      .filter(Boolean)
      .join("\n\n");

    const tools = [
      {
        name: "collect_lead",
        description: "Save visitor contact details for callback, demo, or support inquiry.",
        parameters: {
          type: "OBJECT",
          properties: {
            name: { type: "STRING" },
            email: { type: "STRING" },
            phone: { type: "STRING" },
            note: { type: "STRING" },
          },
        },
      },
    ];

    if (hasNav) {
      tools.unshift({
        name: "navigate_to",
        description: "Navigate visitor to one of the available website pages.",
        parameters: {
          type: "OBJECT",
          properties: {
            path: { type: "STRING", description: "Exact page path from Available pages" },
            reply: { type: "STRING", description: "Short confirmation under 8 words" },
          },
          required: ["path"],
        },
      });
    }

    // 3. Multi-turn conversation history (capped at last 6 turns)
    const safeHistory = Array.isArray(history)
      ? history
          .slice(-6)
          .filter((m) => m?.text)
          .map((m) => ({
            role: m.role === "model" ? "model" : "user",
            parts: [{ text: String(m.text).slice(0, 500) }],
          }))
      : [];

    const contents = [...safeHistory, { role: "user", parts: [{ text: message }] }];

    const { text, functionCall } = await generateGeminiResponse({
      contents,
      systemInstruction,
      tools,
      apikey: user.geminiApiKey,
      user,
    });

    if (user.plan === "free") {
      User.findByIdAndUpdate(user._id, { $inc: { totalMessages: 1 } }).exec();
    }

    // 4. Execute tool calls safely
    if (functionCall?.name === "navigate_to") {
      const target = functionCall.args?.path || "";
      const matchedPage = user.pages.find(
        (p) => p.path === target || p.name?.toLowerCase() === target.toLowerCase()
      );
      if (matchedPage) {
        if (currentPath === matchedPage.path) {
          return res.json({ success: true, aiResponse: `${matchedPage.name} is already open` });
        }
        return res.json({
          success: true,
          action: "navigate",
          path: matchedPage.path,
          response: functionCall.args?.reply || `Opening ${matchedPage.name}`,
        });
      }
    }

    if (functionCall?.name === "collect_lead") {
      const { name = "", email = "", phone = "", note = "" } = functionCall.args || {};
      await Lead.create({ userId: user._id, name, email, phone, note });
      return res.json({
        success: true,
        aiResponse: "Thanks! I've saved your details and our team will reach out soon.",
      });
    }

    return res.json({ success: true, aiResponse: text || "How can I help you today?" });
  } catch (error) {
    console.log("askAssistant error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Assistant AI error",
    });
  }
};
