import dns from "dns";
import mongoose from "mongoose";

const connectDB = async () => {
  const opts = { serverSelectionTimeoutMS: 8000 };
  try {
    await mongoose.connect(process.env.MONGODB_URL, opts);
    console.log("DB connected");
  } catch (error) {
    if (error.message?.includes("querySrv")) {
      try {
        dns.setServers(["8.8.8.8", "1.1.1.1"]);
        await mongoose.connect(process.env.MONGODB_URL, opts);
        console.log("DB connected");
        return;
      } catch (retryErr) {
        error = retryErr;
      }
    }
    console.error("DB connection failed:", error.message);
    process.exit(1);
  }
};

export default connectDB;
