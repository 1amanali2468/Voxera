import { generateGeminiResponse } from "../Configs/gemini.js";
import User from "../Models/user.model.js";

export const getAssistantConfig = async (req, res) => {
  try{
    const {userId} = req.params
    const user = await User.findById(userId).select("-geminiApiKey")

    if(!user){
      return res.status(404).json({message:"failed to get user"})
    }
    return res.status(200).json({message:"Assistant Config data ", user})
  } catch(error){
    return res.status(500).json({message:`Assistant config failed ${error}`})
  }
}


export const askAssistant = async (req, res) =>{
  try{
    const {message, userId} = req.body;

    if(!message || !userId){
      return res.status(400).json({message:"Message and userid are required"});
    }

    const user = await User.findById(userId);

    if(!user) {
      return res.status(404).json({message:"user is not found"});
    }

    if(!user.geminiApiKey){
      return res.status(404).json({message:"gemini api key is not added"});
    }

    if(user.plan === "free" && user.totalMessages >= user.requestLimit){
      return res.status(400).json({message:"free limit reached"});
    }

    if(user.plan === "pro" && user.proExpiresAt && new Date(user.proExpiresAt) < new Date()){
      user.plan = "free";
      User.updateOne({ _id: user._id }, { plan: "free" }).exec();
      return res.status(400).json({message: "pro plan expired"})
    }

    const cleanMessage = message.toLowerCase().trim();

    if(user.enableNavigation && user.pages?.length){

      // navigation commands 
      const navigationWords = [
        "open",
        "go",
        "start",
        "show",
        "navigate",
        "take me",
      ];

      const wantsNavigation = navigationWords.some((word)=> cleanMessage.startsWith(word));

      if(wantsNavigation){
        const matchedPage = user.pages.find((page)=>
        page.keywords?.some((keyword)=>
        keyword && keyword.trim() && cleanMessage.includes(
          keyword.trim().toLowerCase()
        )));

        if(matchedPage){
          if(req.body.currentPath === matchedPage.path){
            return res.json({
              success : true,
              response: `${matchedPage.name} already open`
            });
          }

          return res.json({
            success:true,
            action:"navigate",
            path:matchedPage.path,
            response: `Opening ${matchedPage.name}`,
          });
        }
      }
    }

    const prompt = `You are ${user.assistantName}, smart voice assistant for ${user.businessName || "our website"}.
Business details: ${user.businessDescription || "helpful assistant"}.
Rules:
- Respond in under 12 words
- Fast, direct, natural voice reply
- Do not repeat instructions

User: ${message}`;

    const aiResponse = await generateGeminiResponse({prompt, apikey: user.geminiApiKey, user});

    // Non-blocking update so client gets response instantly
    if(user.plan === "free"){
      User.findByIdAndUpdate(user._id, { $inc: { totalMessages: 1 } }).exec();
      user.totalMessages += 1;
    }

    return res.json({success:true, aiResponse});


  } catch(error){

    console.log("askAssistant error:", error);
    return res.status(500).json({
      success:false,
      message: error.message || "Assistant AI error"
    });
  }
}
