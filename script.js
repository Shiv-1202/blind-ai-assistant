let keepVoiceListening = false;

let cameraStream = null;
let readerStream = null;
let objectModel = null;
let detectionRunning = false;

let selectedLanguage = "en-US";
let lastSpokenObjectsTime = 0;
let lastVoiceReply = "";
let lastReadText = "";
let isReadingAloud = false;

let voiceRecognition = null;
let voiceListening = false;


// SPEECH FUNCTION
function speak(message) {
    return new Promise(resolve => {
        window.speechSynthesis.cancel();

        const speech = new SpeechSynthesisUtterance(message);
        speech.lang = selectedLanguage;
        speech.rate = 0.85;

        speech.onend = resolve;
        speech.onerror = resolve;

        window.speechSynthesis.speak(speech);
    });
}


// VOICE REPLY
function reply(message) {
    lastVoiceReply = message;

    const result = document.getElementById("voice-result");

    if (result) {
        result.innerText = message;
    }

    speak(message);
}


// MULTIPLE OBJECT DETECTION SPEECH
function speakMultipleObjects(predictions) {
    const now = Date.now();

    if (now - lastSpokenObjectsTime < 5000) return;

    const hindiNames = {
        person: "व्यक्ति",
        bottle: "बोतल",
        chair: "कुर्सी",
        cup: "कप",
        book: "किताब",
        laptop: "लैपटॉप",
        car: "कार",
        dog: "कुत्ता",
        cat: "बिल्ली",
        cell_phone: "मोबाइल फोन",
        tv: "टीवी",
        keyboard: "कीबोर्ड",
        mouse: "माउस",
        backpack: "बैग",
        handbag: "हैंडबैग",
        bicycle: "साइकिल",
        motorcycle: "मोटरसाइकिल",
        bus: "बस",
        truck: "ट्रक",
        apple: "सेब",
        banana: "केला",
        orange: "संतरा",
        clock: "घड़ी",
        scissors: "कैंची",
        remote: "रिमोट",
        potted_plant: "गमला",
        dining_table: "डाइनिंग टेबल",
        couch: "सोफा",
        bed: "बिस्तर",
        toilet: "टॉयलेट"
    };

    const names = [...new Set(
        predictions
            .filter(item => item.score > 0.40)
            .map(item => item.class)
    )];

    if (!names.length) return;

    const message = selectedLanguage === "hi-IN"
        ? "मुझे सामने ये चीजें दिखाई दे रही हैं: " +
          names.map(name => hindiNames[name] || name).join(", ")
        : "I can see these objects: " +
          names.map(name => name.replace(/_/g, " ")).join(", ");

    lastSpokenObjectsTime = now;
    speak(message);
}


// OPEN SCREENS
async function openScreen(screen) {
    const screenBox = document.getElementById("screen");
    const title = document.getElementById("screen-title");
    const description = document.getElementById("screen-description");

    if (!screenBox || !title || !description) {
        console.error("Screen elements not found in HTML.");
        return;
    }

    screenBox.style.display = "block";

    if (screen !== "camera") {
        detectionRunning = false;

        if (cameraStream) {
            cameraStream.getTracks().forEach(track => track.stop());
            cameraStream = null;
        }
    }

    if (screen === "camera") {
        title.innerText = "AI Camera Assistant";

        description.innerHTML = `
            <button onclick="startVoiceCommand()">Voice Command</button>

            <p id="voice-result">Speak your command.</p>

            <label>Voice Language:</label>

            <select onchange="selectedLanguage = this.value">
                <option value="en-US">English</option>
                <option value="hi-IN">Hindi</option>
            </select>

            <p id="status">Loading AI Model...</p>

            <div style="position:relative;width:100%;max-width:500px;">
                <video id="camera-preview" autoplay playsinline
                    style="width:100%;border-radius:15px;"></video>

                <canvas id="detection-canvas"
                    style="position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;"></canvas>
            </div>

            <p id="objects">Objects will appear here.</p>
        `;

        try {
    cameraStream = await navigator.mediaDevices.getUserMedia({
        video: {
            facingMode: { ideal: "environment" }
        },
        audio: false
    });

    const video = document.getElementById("camera-preview");

    video.srcObject = cameraStream;
    await video.play();

    objectModel = await cocoSsd.load();

    document.getElementById("status").innerText =
        "AI Camera is Ready!";

    detectionRunning = true;
    detectObjects();

} catch (error) {
    const status = document.getElementById("status");

    if (status) {
        status.innerText = "Camera Error: " + error.message;
    }
}
    } else if (screen === "voice") {
        title.innerText = "Voice Assistant";

        description.innerHTML = `
            <button onclick="startVoiceCommand()">Start Voice Assistant</button>
            <p id="voice-result">Press the button and speak.</p>
        `;

    } else if (screen === "reader") {
        title.innerText = "Text Reader";

        description.innerHTML = `
            <button onclick="startTextReader()">Start Camera</button>

            <video id="reader-camera" autoplay playsinline
                style="width:100%;max-width:500px;"></video>

            <button onclick="readText()">Read Text</button>

            <button onclick="stopReading()">Stop Reading</button>

            <button onclick="readAgain()">Read Again</button>

            <p id="reader-result">Recognized text will appear here.</p>
        `;
    }
}


// OBJECT DETECTION
async function detectObjects() {
    if (!detectionRunning || !objectModel) return;

    const video = document.getElementById("camera-preview");
    const canvas = document.getElementById("detection-canvas");

    if (!video || !canvas || video.readyState < 2) {
        if (detectionRunning) requestAnimationFrame(detectObjects);
        return;
    }

    try {
        const predictions = await objectModel.detect(video);

        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;

        const ctx = canvas.getContext("2d");

        ctx.clearRect(0, 0, canvas.width, canvas.height);

        const names = [];

        predictions.forEach(prediction => {
            if (prediction.score < 0.40) return;

            const [x, y, width, height] = prediction.bbox;

            ctx.strokeStyle = "#00ff00";
            ctx.lineWidth = 3;
            ctx.strokeRect(x, y, width, height);

            ctx.fillStyle = "#00ff00";
            ctx.font = "18px Arial";

            ctx.fillText(
                prediction.class,
                x,
                Math.max(20, y - 5)
            );

            names.push(prediction.class);
        });

        const objects = document.getElementById("objects");

        if (objects) {
            objects.innerText = names.length
                ? "Detected: " + [...new Set(names)].join(", ")
                : "No objects detected";
        }

        speakMultipleObjects(predictions);

    } catch (error) {
        console.error("Detection error:", error);
    }

    if (detectionRunning) {
        requestAnimationFrame(detectObjects);
    }
}


// VOICE ASSISTANT
function startVoiceCommand() {
    const SpeechRecognition =
        window.SpeechRecognition ||
        window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
        alert("Your browser does not support Voice Commands.");
        return;
    }

    if (voiceListening) return;

    voiceRecognition = new SpeechRecognition();

    voiceRecognition.lang = "en-US";
    voiceRecognition.continuous = true;
    voiceRecognition.interimResults = false;

    const result = document.getElementById("voice-result");

    voiceRecognition.onstart = function() {
        voiceListening = true;

        if (result) result.innerText = "Listening...";
    };

    voiceRecognition.onresult = async function(event) {
        const command = event.results[event.results.length - 1][0]
            .transcript.toLowerCase()
            .replace(/[.,!?]/g, "")
            .trim();

        if (
            isReadingAloud &&
            !command.includes("stop") &&
            !command.includes("repeat")
        ) {
            return;
        }

        if (result) {
            result.innerText = "You said: " + command;
        }

        if (command.includes("hello") || command.includes("hi")) {
            reply("Hello! How can I help you?");

        } else if (command.includes("help")) {
            reply("Say open camera, what is in front of me, read, read text, repeat or stop reading.");

        } else if (command.includes("what can you do")) {
            reply("I can identify objects and read printed English text.");

        } else if (
            command.includes("stop reading") ||
            command === "stop"
        ) {
            stopReading();

            if (result) result.innerText = "Reading stopped.";

        } else if (
            command.includes("repeat") ||
            command.includes("read again")
        ) {
            readAgain();

        } else if (
            command.includes("read text") ||
            command.includes("read this") ||
            command.includes("start reading")
        ) {
            readText();

        } else if (command === "read") {
            reply("Opening Text Reader.");

            await openScreen("reader");

            setTimeout(() => {
                startTextReader();
            }, 1000);

        } else if (
            command.includes("open camera") ||
            command.includes("start camera") ||
            command.includes("camera open") ||
            command.includes("open the camera") ||
            command.includes("what is in front of me") ||
            command.includes("what is it in front of me") ||
            command.includes("what is this") ||
            command.includes("what can you see")
        ) {
            reply("Opening Camera Assistant.");

            await openScreen("camera");

        } else {
            reply("Sorry, I did not understand. Please say Help.");
        }
    };

    voiceRecognition.onerror = function(event) {
        voiceListening = false;

        if (result) {
            result.innerText = "Voice error: " + event.error;
        }
    };

    voiceRecognition.onend = function() {
        voiceListening = false;

        if (keepVoiceListening && voiceRecognition) {
            setTimeout(function() {
                if (!keepVoiceListening || !voiceRecognition) return;

                try {
                    voiceRecognition.start();
                } catch (error) {
                    console.log("Voice recognition restarting.");
                }
            }, 700);
        }
    };

    keepVoiceListening = true;

    try {
        voiceRecognition.start();
    } catch (error) {
        voiceListening = false;

        if (result) {
            result.innerText = "Microphone error: " + error.message;
        }
    }
}


async function startTextReader() {
    const video = document.getElementById("reader-camera");
    const result = document.getElementById("reader-result");

    if (!video) return;

    try {
        if (readerStream) {
            readerStream.getTracks().forEach(track => track.stop());
        }

        readerStream = await navigator.mediaDevices.getUserMedia({
            video: {
                facingMode: { ideal: "environment" }
            },
            audio: false
        });

        video.srcObject = readerStream;

        await video.play();

        if (result) {
            result.innerText = "Camera is ready. Say Read Text.";
        }

    } catch (error) {
        if (result) {
            result.innerText = "Camera Error: " + error.message;
        }
    }
}

// READ TEXT
async function readText() {
    const video = document.getElementById("reader-camera");
    const result = document.getElementById("reader-result");

    if (!video || !video.srcObject || video.readyState < 2) {
        if (result) result.innerText = "Please start the camera first.";
        return;
    }

    if (result) result.innerText = "Recognizing text...";

    try {
        const canvas = document.createElement("canvas");

        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;

        const ctx = canvas.getContext("2d");

        ctx.drawImage(video, 0, 0);

        const output = await Tesseract.recognize(canvas, "eng");

        const text = output.data.text.trim();

        if (!text) {
            result.innerText = "No text found. Try better lighting.";
            return;
        }

        lastReadText = text;
        result.innerText = text;

        isReadingAloud = true;

        window.speechSynthesis.cancel();

        const words = text.split(/\s+/);
        const chunks = [];

        let currentChunk = "";

        for (const word of words) {
            if ((currentChunk + " " + word).length > 180) {
                if (currentChunk) chunks.push(currentChunk);
                currentChunk = word;
            } else {
                currentChunk += (currentChunk ? " " : "") + word;
            }
        }

        if (currentChunk) chunks.push(currentChunk);

        for (const chunk of chunks) {
            if (!isReadingAloud) break;

            await new Promise(resolve => {
                const speech = new SpeechSynthesisUtterance(chunk);

                speech.lang = "en-US";
                speech.rate = 0.85;

                speech.onend = resolve;
                speech.onerror = resolve;

                window.speechSynthesis.speak(speech);
            });
        }

        isReadingAloud = false;

    } catch (error) {
        isReadingAloud = false;

        if (result) {
            result.innerText = "Reading error: " + error.message;
        }
    }
}


// STOP READING
function stopReading() {
    isReadingAloud = false;
    window.speechSynthesis.cancel();
}


// REPEAT TEXT
function readAgain() {
    if (lastReadText) {
        isReadingAloud = true;

        window.speechSynthesis.cancel();

        const speech = new SpeechSynthesisUtterance(lastReadText);
        speech.lang = "en-US";
        speech.rate = 0.85;

        speech.onend = function() {
            isReadingAloud = false;
        };

        speech.onerror = function() {
            isReadingAloud = false;
        };

        window.speechSynthesis.speak(speech);
    }
}


function goHome() {
    keepVoiceListening = false;
    detectionRunning = false;

    stopReading();

    if (cameraStream) {
        cameraStream.getTracks().forEach(track => track.stop());
        cameraStream = null;
    }

    if (readerStream) {
        readerStream.getTracks().forEach(track => track.stop());
        readerStream = null;
    }

    if (voiceRecognition) {
        voiceRecognition.onend = null;
        voiceRecognition.stop();
        voiceRecognition = null;
        voiceListening = false;
    }

    objectModel = null;

    const screenBox = document.getElementById("screen");

    if (screenBox) {
        screenBox.style.display = "none";
    }
}