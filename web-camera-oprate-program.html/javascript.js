const video = document.getElementById('video');
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const startBtn = document.getElementById('startBtn');
const stopBtn = document.getElementById('stopBtn');
const statusDiv = document.getElementById('status');

let handModel;
let faceModel;
let stream;
let isRunning = false;

let blinkCount = 0;
let lastBlinkTime = 0;
let brightnessLevel = 1; // 1 = normal

let gazedElement = null;

async function loadModel() {
    statusDiv.textContent = 'Loading models...';
    // Load MediaPipe hands & facemesh models properly (assuming tensorflow-models library usage)
    handModel = await handpose.load();
    faceModel = await facemesh.load();
    statusDiv.textContent = 'Models loaded. Click Start Camera.';
}

async function startCamera() {
    try {
        stream = await navigator.mediaDevices.getUserMedia({ video: true });
        video.srcObject = stream;
        video.onloadedmetadata = () => {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            isRunning = true;
            detectHands();
        };
        statusDiv.textContent = 'Camera started.';
    } catch (err) {
        statusDiv.textContent = 'Error accessing camera: ' + err.message;
    }
}

function stopCamera() {
    if (stream) {
        stream.getTracks().forEach(track => track.stop());
        isRunning = false;
        statusDiv.textContent = 'Camera stopped.';
    }
}

async function detectHands() {
    if (!isRunning) return;

    const handPredictions = await handModel.estimateHands(video);
    const facePredictions = await faceModel.estimateFaces(video);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    // Blink Detection Logic
    if (facePredictions.length > 0) {
        const face = facePredictions[0];

        // Left eye landmarks
        const leftEyeUpper = face.scaledMesh[159];
        const leftEyeLower = face.scaledMesh[145];

        // Right eye landmarks
        const rightEyeUpper = face.scaledMesh[386];
        const rightEyeLower = face.scaledMesh[374];

        // Calculate vertical eye opening distance (y-coordinates difference)
        const leftEyeDist = Math.abs(leftEyeUpper[1] - leftEyeLower[1]);
        const rightEyeDist = Math.abs(rightEyeUpper[1] - rightEyeLower[1]);

        const avgEyeDist = (leftEyeDist + rightEyeDist) / 2;

        const currentTime = Date.now();

        // Blink threshold - adjust this based on testing
        const blinkThreshold = 6;

        if (avgEyeDist < blinkThreshold) {
            // Eye closed (blink detected)
            if (currentTime - lastBlinkTime > 400) { // debounce to count distinct blinks
                blinkCount++;
                lastBlinkTime = currentTime;

                if (blinkCount === 1) {
                    brightnessLevel = Math.max(0.05, brightnessLevel - 0.1);
                    document.body.style.filter = `brightness(${brightnessLevel})`;
                    statusDiv.textContent = 'Gesture: Single blink - Brightness decreased';
                    console.log('Single blink: Brightness decreased');
                }
                else if (blinkCount === 2) {
                    brightnessLevel = Math.min(1, brightnessLevel + 0.1);
                    document.body.style.filter = `brightness(${brightnessLevel})`;
                    statusDiv.textContent = 'Gesture: Double blink - Brightness increased';
                    console.log('Double blink: Brightness increased');
                    blinkCount = 0; // reset
                }
            }
        } else {
            // Reset blink count if no blink for 2 seconds
            if (currentTime - lastBlinkTime > 2000) {
                blinkCount = 0;
            }
        }
    }

    // Hand detection and other gestures (simplified, added drawHand function if desired)
    if (handPredictions.length > 0) {
        const hand = handPredictions[0];
        drawHand(hand);
    }

    requestAnimationFrame(detectHands);
}

function drawHand(hand) {
    const landmarks = hand.landmarks;
    ctx.strokeStyle = 'red';
    ctx.lineWidth = 2;

    const connections = [
        [0,1],[1,2],[2,3],[3,4], // Thumb
        [0,5],[5,6],[6,7],[7,8], // Index
        [0,9],[9,10],[10,11],[11,12], // Middle
        [0,13],[13,14],[14,15],[15,16], // Ring
        [0,17],[17,18],[18,19],[19,20] // Pinky
    ];

    connections.forEach(([i, j]) => {
        ctx.beginPath();
        ctx.moveTo(landmarks[i][0], landmarks[i][1]);
        ctx.lineTo(landmarks[j][0], landmarks[j][1]);
        ctx.stroke();
    });

    landmarks.forEach(point => {
        ctx.beginPath();
        ctx.arc(point[0], point[1], 5, 0, 2 * Math.PI);
        ctx.fillStyle = 'blue';
        ctx.fill();
    });
}

startBtn.addEventListener('click', startCamera);
stopBtn.addEventListener('click', stopCamera);

// Load models on page load
loadModel();
