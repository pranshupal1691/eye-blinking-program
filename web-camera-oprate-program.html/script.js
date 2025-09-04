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
let videoElement;
let winkCount = 0;
let lastWinkTime = 0;
let eyeHoldStart = 0;
let isEyeHold = false;
let gazePoint;
let lastGazeTime = 0;
let gazedElement = null;
let lastGazeDirectionTime = 0;

// Load the handpose and facemesh models
async function loadModel() {
    statusDiv.textContent = 'Loading models...';
    handModel = await handpose.load();
    faceModel = await facemesh.load();
    statusDiv.textContent = 'Models loaded. Click Start Camera.';
}

// Start camera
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

// Stop camera
function stopCamera() {
    if (stream) {
        stream.getTracks().forEach(track => track.stop());
        isRunning = false;
        statusDiv.textContent = 'Camera stopped.';
    }
}

// Detect hands and faces, process gestures
async function detectHands() {
    if (!isRunning) return;

    const handPredictions = await handModel.estimateHands(video);
    const facePredictions = await faceModel.estimateFaces(video);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    // Detect eye gestures
    if (facePredictions.length > 0) {
        const face = facePredictions[0];
        const leftEyeUpper = face.scaledMesh[159]; // Left eye upper
        const leftEyeLower = face.scaledMesh[145]; // Left eye lower
        const leftEyeLeft = face.scaledMesh[33]; // Left eye left corner
        const leftEyeRight = face.scaledMesh[133]; // Left eye right corner
        const rightEyeUpper = face.scaledMesh[386]; // Right eye upper
        const rightEyeLower = face.scaledMesh[374]; // Right eye lower
        const rightEyeLeft = face.scaledMesh[362]; // Right eye left corner
        const rightEyeRight = face.scaledMesh[263]; // Right eye right corner

        // Iris centers for gaze
        const leftIris = face.scaledMesh[468]; // Left iris center
        const rightIris = face.scaledMesh[473]; // Right iris center

        const leftEyeDist = Math.abs(leftEyeUpper[1] - leftEyeLower[1]);
        const rightEyeDist = Math.abs(rightEyeUpper[1] - rightEyeLower[1]);
        const avgEyeDist = (leftEyeDist + rightEyeDist) / 2;

        console.log('Eye distances:', leftEyeDist, rightEyeDist, avgEyeDist);

        const currentTime = Date.now();

        // Blink detection for brightness and button press
        if (avgEyeDist < 5) { // Both eyes closed (blink) - increased threshold
            if (currentTime - lastBlinkTime > 500) { // New blink
                blinkCount++;
                lastBlinkTime = currentTime;
                if (blinkCount === 1) {
                    brightnessLevel = Math.max(0.05, brightnessLevel - 0.05);
                    document.body.style.filter = `brightness(${brightnessLevel})`;
                    statusDiv.textContent = 'Gesture: Single blink - Brightness decreased by 5%';
                    console.log('Single blink: Brightness decreased by 5%');
                } else if (blinkCount === 2) {
                    brightnessLevel = Math.min(1, brightnessLevel + 0.05);
                    document.body.style.filter = `brightness(${brightnessLevel})`;
                    statusDiv.textContent = 'Gesture: Double blink - Brightness increased by 5%';
                    console.log('Double blink: Brightness increased by 5%');
                    // Double blink for button press
                    if (gazedElement) {
                        gazedElement.click();
                        statusDiv.textContent = 'Gesture: Double blink - Button clicked';
                        console.log('Double blink: Button clicked');
                    }
                    blinkCount = 0; // Reset
                }
            }
        } else {
            if (currentTime - lastBlinkTime > 2000) { // Reset if no blink for 2s
                blinkCount = 0;
            }
        }

        // Gaze detection
        const leftGazeRatio = (leftIris[0] - leftEyeLeft[0]) / (leftEyeRight[0] - leftEyeLeft[0]);
        const rightGazeRatio = (rightIris[0] - rightEyeLeft[0]) / (rightEyeRight[0] - rightEyeLeft[0]);

        if (leftGazeRatio < 0.3) { // Left eye looking left
            statusDiv.textContent = 'Gesture: Left eye gaze - Previous page';
            console.log('Left eye gaze: Previous page');
            history.back(); // Previous page
        } else if (rightGazeRatio > 0.7) { // Right eye looking right
            statusDiv.textContent = 'Gesture: Right eye gaze - Next page';
            console.log('Right eye gaze: Next page');
            history.forward(); // Next page
        }

        // Eye hold detection
        if (avgEyeDist < 5) { // Both eyes closed
            if (!isEyeHold) {
                eyeHoldStart = currentTime;
                isEyeHold = true;
            } else if (currentTime - eyeHoldStart > 3000) { // 3 seconds
                console.log('Eye hold: Logout');
                alert('Logged out due to eye hold gesture');
                // Or redirect: window.location.href = '/login';
                isEyeHold = false;
            }
        } else {
            isEyeHold = false;
        }
    }

    if (handPredictions.length > 0) {
        const hand = handPredictions[0];
        drawHand(hand);

        // Simple gesture recognition
        const landmarks = hand.landmarks;
        const indexTip = landmarks[8]; // Index finger tip
        const thumbTip = landmarks[4]; // Thumb tip

        // Mouse movement: Move cursor based on index finger position
        const mouseX = (indexTip[0] / video.videoWidth) * window.innerWidth;
        const mouseY = (indexTip[1] / video.videoHeight) * window.innerHeight;
        // Simulate mouse move (limited in web, use pointer events if possible)
        // For demo, log position
        console.log('Mouse position:', mouseX, mouseY);

        // Clicking: If thumb and index are close
        const distance = Math.sqrt((thumbTip[0] - indexTip[0])**2 + (thumbTip[1] - indexTip[1])**2);
        if (distance < 50) {
            // Simulate click
            console.log('Click detected');
            // For actual click, might need to dispatch events or use libraries
        }

        // Scrolling: Detect hand moving up/down
        const palmBase = landmarks[0];
        const middleFingerBase = landmarks[9];
        const verticalMovement = palmBase[1] - middleFingerBase[1];
        if (Math.abs(verticalMovement) > 100) {
            if (verticalMovement > 0) {
                window.scrollBy(0, 10); // Scroll down
            } else {
                window.scrollBy(0, -10); // Scroll up
            }
        }

        // Volume/Brightness: Hand left/right for volume, up/down for brightness (simulated)
        const horizontalMovement = palmBase[0] - middleFingerBase[0];
        if (Math.abs(horizontalMovement) > 100) {
            if (horizontalMovement > 0) {
                console.log('Increase volume');
                // Simulate: In real app, use Web Audio API or external
            } else {
                console.log('Decrease volume');
            }
        } else if (Math.abs(verticalMovement) > 100) {
            if (verticalMovement > 0) {
                console.log('Increase brightness');
            } else {
                console.log('Decrease brightness');
            }
        }

        // Tab Switching: Hand wave left/right
        // Track previous position
        if (!window.prevPalmX) window.prevPalmX = palmBase[0];
        const deltaX = palmBase[0] - window.prevPalmX;
        if (Math.abs(deltaX) > 200) {
            if (deltaX > 0) {
                console.log('Switch to next tab');
                // Simulate: window.open('next.html') or use browser extension
            } else {
                console.log('Switch to previous tab');
            }
        }
        window.prevPalmX = palmBase[0];

        // Slide Control: Similar to tab switching
        // Assume presentation controls
        if (Math.abs(deltaX) > 200) {
            if (deltaX > 0) {
                console.log('Next slide');
                // Dispatch key event for next slide
                document.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowRight'}));
            } else {
                console.log('Previous slide');
                document.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowLeft'}));
            }
        }

        // Media Controls: Detect specific gestures
        // Play/Pause: Fist
        const isFist = distance < 30; // Thumb and index close, assume fist
        if (isFist) {
            console.log('Play/Pause media');
            // Control video element
            videoElement = document.querySelector('video:not(#video)');
            if (videoElement) {
                if (videoElement.paused) {
                    videoElement.play();
                } else {
                    videoElement.pause();
                }
            }
        }

        // Mute: Hand open
        const isOpen = distance > 100;
        if (isOpen) {
            console.log('Mute/Unmute');
            if (videoElement) {
                videoElement.muted = !videoElement.muted;
            }
        }

        // Special Effects: Add filters based on gesture
        // For example, if hand is rotated, apply filter
        const wrist = landmarks[0];
        const indexBase = landmarks[5];
        const angle = Math.atan2(indexBase[1] - wrist[1], indexBase[0] - wrist[0]);
        if (angle > 0.5) {
            video.style.filter = 'sepia(100%)';
        } else if (angle < -0.5) {
            video.style.filter = 'grayscale(100%)';
        } else {
            video.style.filter = 'none';
        }
    }

    requestAnimationFrame(detectHands);
}

// Draw hand landmarks
function drawHand(hand) {
    const landmarks = hand.landmarks;
    ctx.strokeStyle = 'red';
    ctx.lineWidth = 2;

    // Draw connections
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

    // Draw points
    landmarks.forEach(point => {
        ctx.beginPath();
        ctx.arc(point[0], point[1], 5, 0, 2 * Math.PI);
        ctx.fillStyle = 'blue';
        ctx.fill();
    });
}

const showVideoBtn = document.getElementById('showVideoBtn');
const sampleVideo = document.getElementById('sampleVideo');

startBtn.addEventListener('click', startCamera);
stopBtn.addEventListener('click', stopCamera);

showVideoBtn.addEventListener('click', () => {
    if (sampleVideo.style.display === 'none') {
        sampleVideo.style.display = 'block';
        showVideoBtn.textContent = 'Hide Sample Video';
    } else {
        sampleVideo.style.display = 'none';
        showVideoBtn.textContent = 'Show Sample Video for Media Controls';
    }
});

// Initialize WebGazer
function initWebGazer() {
    webgazer.setGazeListener((data, elapsedTime) => {
        if (data == null) return;

        const x = data.x;
        const y = data.y;

        // Move gaze point
        if (!gazePoint) {
            gazePoint = document.createElement('div');
            gazePoint.style.position = 'absolute';
            gazePoint.style.width = '20px';
            gazePoint.style.height = '20px';
            gazePoint.style.backgroundColor = 'red';
            gazePoint.style.borderRadius = '50%';
            gazePoint.style.pointerEvents = 'none';
            gazePoint.style.zIndex = '1000';
            document.body.appendChild(gazePoint);
        }
        gazePoint.style.left = x + 'px';
        gazePoint.style.top = y + 'px';

        // Check if gazing at a button
        const elements = document.elementsFromPoint(x, y);
        const button = elements.find(el => el.tagName === 'BUTTON');
        if (button) {
            if (gazedElement !== button) {
                if (gazedElement) gazedElement.style.boxShadow = '';
                gazedElement = button;
                button.style.boxShadow = '0 0 10px yellow';
                lastGazeTime = Date.now();
            }
        } else {
            if (gazedElement) {
                gazedElement.style.boxShadow = '';
                gazedElement = null;
            }
        }

        // Navigation based on gaze position
        const currentTime = Date.now();
        if (x < window.innerWidth * 0.2 && currentTime - lastGazeDirectionTime > 1000) {
            statusDiv.textContent = 'Gesture: Gaze left - Previous page';
            console.log('Gaze left: Previous page');
            history.back();
            lastGazeDirectionTime = currentTime;
        } else if (x > window.innerWidth * 0.8 && currentTime - lastGazeDirectionTime > 1000) {
            statusDiv.textContent = 'Gesture: Gaze right - Next page';
            console.log('Gaze right: Next page');
            history.forward();
            lastGazeDirectionTime = currentTime;
        }
    }).begin();
}

// Load model on page load
loadModel();

// Start WebGazer after camera starts
startBtn.addEventListener('click', () => {
    startCamera();
    setTimeout(initWebGazer, 1000); // Delay to ensure camera is ready
});
