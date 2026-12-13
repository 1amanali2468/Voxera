import User from "../Models/user.model.js";
import Knowledge from "../Models/knowledge.model.js";
import Lead from "../Models/lead.model.js";
import { generateEmbedding } from "../Configs/gemini.js";
import { chunkText, fetchWebsiteText } from "../Utils/rag.js";

export const getCurrentUser = async (req, res) => {
  try {
    const user = await User.findById(req.userId);
    if (!user) {
      return res.status(404).json({ message: "failed to get current user" });
    }
    return res.status(200).json(user);
  } catch (error) {
    return res.status(500).json({ message: `getCurrentUser error ${error}` });
  }
};

export const saveAssistant = async (req, res) => {
  try {
    const {
      assistantName,
      businessName,
      businessType,
      businessDescription,
      tone,
      theme,
      geminiApiKey,
      pages,
      websiteUrl,
    } = req.body;
    const user = await User.findById(req.userId);
    if (!user) {
      return res.status(404).json({ message: "failed to get current user" });
    }
    user.assistantName = assistantName;
    user.businessName = businessName;
    user.businessType = businessType;
    user.businessDescription = businessDescription;
    user.tone = tone;
    user.theme = theme;
    if (geminiApiKey) user.geminiApiKey = geminiApiKey;
    if (websiteUrl !== undefined) user.websiteUrl = websiteUrl;
    user.geminiStatus = "active";
    user.pages = pages || [];
    user.isSetupComplete = true;
    await user.save();
    return res.status(200).json({ message: "Assistant saved successfully", user });
  } catch (error) {
    return res.status(500).json({ message: `failed to save Assistant ${error}` });
  }
};

export const syncKnowledge = async (req, res) => {
  try {
    const { websiteUrl, customText } = req.body;
    const user = await User.findById(req.userId);
    if (!user) return res.status(404).json({ message: "User not found" });

    let combined = customText?.trim() || "";
    const source = websiteUrl?.trim() || "custom";

    if (websiteUrl?.trim()) {
      const scraped = await fetchWebsiteText(websiteUrl.trim());
      combined = [scraped, combined].filter(Boolean).join("\n");
    }

    const chunks = chunkText(combined);
    if (!chunks.length) {
      return res.status(400).json({ message: "No readable text found to index" });
    }

    const docs = await Promise.all(
      chunks.map(async (text) => ({
        userId: user._id,
        source,
        text,
        embedding: (await generateEmbedding({ text, apikey: user.geminiApiKey })) || [],
      }))
    );

    await Knowledge.deleteMany({ userId: user._id });
    await Knowledge.insertMany(docs);

    user.websiteUrl = websiteUrl?.trim() || user.websiteUrl;
    user.knowledgeCount = docs.length;
    await user.save();

    return res.json({ success: true, count: docs.length, user });
  } catch (error) {
    return res.status(500).json({ message: error.message || "Knowledge sync failed" });
  }
};

export const getLeads = async (req, res) => {
  try {
    const leads = await Lead.find({ userId: req.userId }).sort({ createdAt: -1 }).limit(20);
    return res.json({ leads });
  } catch (error) {
    return res.status(500).json({ message: "Failed to fetch leads" });
  }
};
