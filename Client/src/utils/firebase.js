import { initializeApp } from "firebase/app";
import {getAuth, GoogleAuthProvider} from "firebase/auth";


const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: "voxeraai-f1bfa.firebaseapp.com",
  projectId: "voxeraai-f1bfa",
  storageBucket: "voxeraai-f1bfa.firebasestorage.app",
  messagingSenderId: "342873566590",
  appId: "1:342873566590:web:588416cd86817a87fd172f",
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

const auth = getAuth(app);
const provider = new GoogleAuthProvider();

export {auth, provider}
