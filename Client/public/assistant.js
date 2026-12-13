
(function () {
  //userData
  const script = document.currentScript;
  const userId = script?.dataset?.userId;
  const CLIENT_ORIGIN = script?.src
    ? new URL(script.src).origin
    : "https://voxeraai.onrender.com";
  const API_ORIGIN = CLIENT_ORIGIN.includes("localhost")
    ? "http://localhost:8001"
    : "https://voxeraaiserver.onrender.com";

  const theme = "dark";
  let assistantConfig = null;

  //load css
  const link = document.createElement("link");

  link.rel = "stylesheet";
  link.href = `${CLIENT_ORIGIN}/assistant.css`;

  document.head.appendChild(link);

  //create popup

  const popup = document.createElement("div");

  popup.className = `voxera-popup theme-${theme}`;

  popup.innerHTML = `
  <div class="voxera-overlay">
</div>
<div class="voxera-content">
  <div class="voxera-top">
    <div class="voxera-orb-wrap">
      <div class="voxera-orb-glow"></div>
      <div class="voxera-orb"></div>
    </div>

    <h2 class="voxera-title">Hello! I'm Voxera AI</h2>

    <p class="voxera-sub">
      Your smart voice assistant.
      <br>
      Ask anything about your website.
    </p>

    <div class="voxera-status">
      Tap button to Speak
    </div>

    <div class="voxera-wave">
      <span></span>
      <span></span>
      <span></span>
      <span></span>
      <span></span>
      <span></span>
    </div>

    <div class="voxera-user-text"></div>

    <div class="voxera-ai-text"></div>
  </div>

  <div class="voxera-bottom">
    <button class="voxera-mic">
      <img src="${CLIENT_ORIGIN}/mic_orig.png" alt="mic" class="voxera-mic-icon" />
    </button>
  </div>

</div>`;

  document.body.appendChild(popup);

  const button = document.createElement("button");

  button.className = `voxera-btn theme-${theme}`;

  button.innerHTML = `<img src="${CLIENT_ORIGIN}/logo.png" alt="logo"/>`;

  document.body.appendChild(button);

  //toggle popup

  let open = false;
  button.onclick = () => {
    open = !open;
    popup.style.display = open ? "flex" : "none";
  };

  // load Assistant

  const loadAssistant = async () => {
    if (!userId) return;
    try {
      const res = await fetch(
        `${API_ORIGIN}/api/assistant/config/${userId}`,
      );

      const data = await res.json();

      if (res.ok && data?.user) {
        assistantConfig = data.user;
        applyConfig();
      }
    } catch (error) {
      console.log("Assistant load Error : ", error);
    }
  };

  const applyConfig = () => {
    if (!assistantConfig) return;

    popup.className = `voxera-popup theme-${assistantConfig.theme}`;

    button.className = `voxera-btn theme-${assistantConfig.theme}`;

    const title = popup.querySelector(".voxera-title");

    title.innerHTML = `Hello I'm ${assistantConfig.assistantName}`;

    const subTitle = popup.querySelector(".voxera-sub");

    subTitle.innerHTML = `
  Welcome to
  ${assistantConfig.businessName}.
  <br/>
  Ask anything about your website.`;
  };
  loadAssistant();

  const status = popup.querySelector(".voxera-status");
  const wave = popup.querySelector(".voxera-wave");
  const userText = popup.querySelector(".voxera-user-text");
  const aiText = popup.querySelector(".voxera-ai-text");
  const mic = popup.querySelector(".voxera-mic");

  // text-speech

  const speak = (text) => {
    if (!text) return;
    window.speechSynthesis.cancel();
    aiText.innerText = text;

    if (assistantConfig && assistantConfig.enableVoice === false) {
      status.innerText = "Tap button to Speak";
      wave.style.opacity = "0";
      return;
    }

    status.innerText = "AI Speaking...";
    wave.style.opacity = "1";

    const speech = new SpeechSynthesisUtterance(text);

    speech.lang = "hi-IN";
    speech.rate = 1.1;
    speech.pitch = 1;
    speech.volume = 1;

    // voice end
    speech.onend = () => {
      status.innerText = "Tap button to Speak";
      wave.style.opacity = "0";
    };

    speech.onerror = () => {
      status.innerText = "Tap button to Speak";
      wave.style.opacity = "0";
    };

    // start speaking
    window.speechSynthesis.speak(speech);
  };

  const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;

  if (SpeechRecognition) {
    const recognition = new SpeechRecognition();

    recognition.lang = "en-US";
    recognition.continuous = false;
    recognition.interimResults = true;

    let isListening = false;
    let submitted = false;
    let latestTranscript = "";
    let silenceTimer = null;

    const historyKey = `voxera_history_${userId || "default"}`;
    const getHistory = () => {
      try {
        return JSON.parse(sessionStorage.getItem(historyKey) || "[]");
      } catch {
        return [];
      }
    };
    const pushHistory = (role, text) => {
      try {
        const next = [...getHistory(), { role, text }].slice(-6);
        sessionStorage.setItem(historyKey, JSON.stringify(next));
      } catch {}
    };

    const submitQuestion = async (text) => {
      if (!text || submitted) return;
      submitted = true;
      clearTimeout(silenceTimer);
      try {
        recognition.stop();
      } catch (_) {}

      status.innerText = "Thinking...";

      try {
        const history = getHistory();
        const res = await fetch(`${API_ORIGIN}/api/assistant/ask`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            message: text,
            userId,
            currentPath: window.location.pathname,
            history,
          }),
        });

        const data = await res.json();
        console.log(data);

        if (data.success) {
          const reply = data.action === "navigate"
            ? data.response
            : data.aiResponse || data.response;
          pushHistory("user", text);
          if (reply) pushHistory("model", reply);

          if (data.action === "navigate") {
            speak(reply);
            setTimeout(() => {
              window.location.href = data.path;
            }, 1500);
          } else {
            speak(reply);
          }
        } else {
          speak(data.message || "Response error please check your plan");
        }
      } catch (error) {
        console.log(error);
        speak("server error");
      }
    };

    mic.onclick = async () => {
      if (isListening) return;
      if (window.speechSynthesis.speaking) {
        window.speechSynthesis.cancel();
      }
      clearTimeout(silenceTimer);
      submitted = false;
      latestTranscript = "";
      isListening = true;
      wave.style.opacity = "1";
      status.innerText = "Listening...";
      userText.innerText = "";
      aiText.innerText = "";

      try {
        if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: true,
          });
          stream.getTracks().forEach((track) => track.stop());
        }
      } catch (micErr) {
        isListening = false;
        wave.style.opacity = "0";
        status.innerText = "Mic blocked. Allow mic in Chrome URL bar.";
        console.error("Mic access error:", micErr);
        return;
      }

      try {
        recognition.start();
      } catch (error) {
        isListening = false;
        wave.style.opacity = "0";
        status.innerText = "Could not start speech recognition";
        console.error("speech recognition start error:", error);
      }
    };

    recognition.onaudiostart = () => {
      status.innerText = "Listening... Speak now";
    };

    recognition.onsoundstart = () => {
      status.innerText = "Hearing sound...";
    };

    recognition.onspeechstart = () => {
      status.innerText = "Hearing speech...";
    };

    recognition.onresult = (e) => {
      let finalText = "";
      let interimText = "";

      for (let i = 0; i < e.results.length; i++) {
        const resultText = e.results[i][0].transcript;
        if (e.results[i].isFinal) {
          finalText += resultText;
        } else {
          interimText += resultText;
        }
      }

      latestTranscript = (finalText + interimText).trim();
      if (latestTranscript) {
        userText.innerText = "You: " + latestTranscript;

        // Smart silence debounce: submit 700ms after user pauses speaking
        clearTimeout(silenceTimer);
        silenceTimer = setTimeout(() => {
          if (latestTranscript && !submitted) {
            submitQuestion(latestTranscript);
          }
        }, 700);
      }

      if (finalText.trim()) {
        clearTimeout(silenceTimer);
        submitQuestion(finalText.trim());
      }
    };

    recognition.onerror = (e) => {
      isListening = false;
      clearTimeout(silenceTimer);
      wave.style.opacity = "0";
      if (e.error === "no-speech") {
        status.innerText = "No speech detected. Tap to retry";
        console.warn(
          "Chrome heard no speech. Check chrome://settings/content/microphone to ensure 'Microphone Array' is selected.",
        );
      } else if (
        e.error === "not-allowed" ||
        e.error === "service-not-allowed"
      ) {
        status.innerText = "Mic permission blocked. Allow mic in browser.";
      } else if (e.error === "network") {
        status.innerText =
          "Speech service network error. Check connection and retry.";
      } else if (e.error !== "aborted") {
        status.innerText = `Speech recognition error: ${e.error}`;
      }
      console.log("speech recognition error: ", e);
    };

    recognition.onend = () => {
      isListening = false;
      clearTimeout(silenceTimer);
      if (!submitted && latestTranscript) {
        submitQuestion(latestTranscript);
        return;
      }
      if (!submitted && status.innerText === "Listening...") {
        status.innerText = "No speech detected. Tap to retry";
        wave.style.opacity = "0";
      }
    };
  } else {
    status.innerText = "Speech Recognition not supported";
  }
})();
