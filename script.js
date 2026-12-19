import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

import {
  getFirestore,
  doc,
  setDoc,
  serverTimestamp,
  addDoc,
  collection,
  getDocs,
  query,
  where,
  orderBy,
  deleteDoc
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

// FIREBASE CONFIGURATION
const firebaseConfig = {
  apiKey: "AIzaSyDcwePYkcL4NmYPkQRxcP0RzFjigELdIkg",
  authDomain: "nutricare-5fcea.firebaseapp.com",
  projectId: "nutricare-5fcea",
  storageBucket: "nutricare-5fcea.firebasestorage.app",
  messagingSenderId: "492037881477",
  appId: "1:492037881477:web:ab97948d965dd540c8b3ec",
  measurementId: "G-VD9R46TC8V"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const $ = (id) => document.getElementById(id);

$("year").textContent = new Date().getFullYear();

// AUTHENTICATION
let isRegisterMode = true;

function showAuthMessage(message, success = false) {
  $("authMessage").textContent = message;
  $("authMessage").style.color = success ? "#197a58" : "#c14f4f";
}

function updateAuthForm() {
  $("authTitle").textContent = isRegisterMode
    ? "Create your account"
    : "Welcome back";

  $("authDescription").textContent = isRegisterMode
    ? "Register to securely save your personal health records."
    : "Login to access your NutriCare account.";

  $("nameLabel").hidden = !isRegisterMode;
  $("authName").hidden = !isRegisterMode;
  $("authName").required = isRegisterMode;

  $("authPassword").autocomplete = isRegisterMode
    ? "new-password"
    : "current-password";

  $("authSubmit").textContent = isRegisterMode
    ? "Create account"
    : "Login";

  $("authSwitchText").textContent = isRegisterMode
    ? "Already have an account?"
    : "Don't have an account?";

  $("switchAuth").textContent = isRegisterMode
    ? "Login"
    : "Register";

  $("forgotPassword").hidden = isRegisterMode;

  showAuthMessage("");
}

$("openAuth").addEventListener("click", () => {
  $("authSection").hidden = false;
  $("authSection").scrollIntoView({ behavior: "smooth" });
});

$("switchAuth").addEventListener("click", () => {
  isRegisterMode = !isRegisterMode;
  $("authForm").reset();
  updateAuthForm();
});

$("authForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  const name = $("authName").value.trim();
  const email = $("authEmail").value.trim();
  const password = $("authPassword").value;

  if (isRegisterMode && !name) {
    showAuthMessage("Please enter your full name.");
    return;
  }

  $("authSubmit").disabled = true;
  $("authSubmit").textContent = "Please wait...";

  try {
    if (isRegisterMode) {
      const result = await createUserWithEmailAndPassword(
        auth,
        email,
        password
      );

      await setDoc(doc(db, "users", result.user.uid), {
        name: name,
        email: email,
        createdAt: serverTimestamp()
      });

      showAuthMessage("Account created successfully!", true);

    } else {
      await signInWithEmailAndPassword(auth, email, password);

      // Firebase confirmed sign-in: close the form and show the signed-in state.
      $("authSection").hidden = true;
      $("openAuth").hidden = true;
      $("logoutBtn").hidden = false;
      if ($("openAuthTop")) $("openAuthTop").hidden = true;
      showAuthMessage("Login successful!", true);

      await loadBMIHistory();
      await loadWaterHistory();
      await loadSleepHistory();
    }

  } catch (error) {
    const errors = {
      "auth/email-already-in-use": "This email is already registered. Please login.",
      "auth/invalid-email": "Please enter a valid email address.",
      "auth/weak-password": "Password must contain at least 6 characters.",
      "auth/invalid-credential": "Incorrect email or password.",
      "auth/user-not-found": "No account found with this email.",
      "auth/wrong-password": "Incorrect password.",
      "auth/too-many-requests": "Too many attempts. Please try again later.",
      "auth/network-request-failed": "Internet connection problem. Please check your connection."
    };

    showAuthMessage(
      errors[error.code] || "Something went wrong: " + error.message
    );

  } finally {
    $("authSubmit").disabled = false;
    $("authSubmit").textContent = isRegisterMode
      ? "Create account"
      : "Login";
  }
});

// FORGOT PASSWORD
$("forgotPassword").addEventListener("click", async () => {
  const email = $("authEmail").value.trim();

  if (!email) {
    showAuthMessage("Please enter your email address first.");
    return;
  }

  try {
    await sendPasswordResetEmail(auth, email);
    showAuthMessage("Password reset email sent. Check your inbox.", true);
  } catch (error) {
    showAuthMessage(error.message);
  }
});

// LOGOUT
$("logoutBtn").addEventListener("click", async () => {
  try {
    await signOut(auth);
    $("authSection").hidden = true;
  } catch (error) {
    alert("Logout failed: " + error.message);
  }
});

// CHECK LOGIN STATUS
onAuthStateChanged(auth, async (user) => {
  if (user) {
    $("openAuth").hidden = true;
    $("logoutBtn").hidden = false;
    $("authSection").hidden = true;
    if ($("openAuthTop")) $("openAuthTop").hidden = true;
  } else {
    $("openAuth").hidden = false;
    $("logoutBtn").hidden = true;
    if ($("openAuthTop")) $("openAuthTop").hidden = false;
  }

  if (typeof loadBMIHistory === "function") await loadBMIHistory();
  if (typeof loadWaterHistory === "function") await loadWaterHistory();
  if (typeof loadSleepHistory === "function") await loadSleepHistory();
});

updateAuthForm();

// BMI CALCULATOR — SAVED TO THE SIGNED-IN USER'S FIRESTORE ACCOUNT
async function loadBMIHistory() {
  const history = $("bmiHistory");
  if (!history) return;
  const user = auth.currentUser;
  if (!user) {
    history.textContent = "Please log in to view your BMI history.";
    return;
  }

  history.textContent = "Loading BMI records...";
  try {
    const recordsRef = collection(db, "users", user.uid, "bmiEntries");
    const snapshot = await getDocs(recordsRef);
    const records = snapshot.docs.map((entry) => entry.data());
    records.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
    history.innerHTML = "";

    if (!records.length) {
      history.textContent = "No BMI records saved yet.";
      return;
    }

    records.slice(0, 10).forEach((record) => {
      const row = document.createElement("div");
      row.className = "history-row";
      row.textContent = `BMI ${Number(record.bmi).toFixed(1)} — ${record.category} | ${record.date} ${record.time}`;
      history.appendChild(row);
    });
  } catch (error) {
    console.error("BMI history error:", error);
    history.textContent = "Could not load BMI history. Please try again.";
  }
}

$("bmiBtn").addEventListener("click", async () => {
  const heightCm = Number($("height").value);
  const weightKg = Number($("weight").value);
  const result = $("bmiResult");

  if (!Number.isFinite(heightCm) || !Number.isFinite(weightKg) || heightCm < 50 || heightCm > 250 || weightKg < 10 || weightKg > 500) {
    result.textContent = "Enter a valid height (50–250 cm) and weight (10–500 kg).";
    return;
  }

  const bmi = weightKg / ((heightCm / 100) ** 2);
  let category = "within the usual adult reference range";
  if (bmi < 18.5) category = "below the usual adult reference range";
  else if (bmi < 25) category = "within the usual adult reference range";
  else if (bmi < 30) category = "above the usual adult reference range";
  else category = "in the higher adult BMI range";

  const user = auth.currentUser;
  if (!user) {
    result.textContent = `Your BMI is ${bmi.toFixed(1)} (${category}). Log in to save this result to your history.`;
    return;
  }

  const button = $("bmiBtn");
  button.disabled = true;
  button.textContent = "Saving...";
  try {
    const now = new Date();
    await addDoc(collection(db, "users", user.uid, "bmiEntries"), {
      heightCm,
      weightKg,
      bmi: Number(bmi.toFixed(1)),
      category,
      date: localDateKey(now),
      time: now.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
      createdAt: serverTimestamp()
    });
    result.innerHTML = `<strong>Your BMI: ${bmi.toFixed(1)}</strong><br>${category}. Your result has been saved.`;
    await loadBMIHistory();
  } catch (error) {
    console.error("BMI save error:", error);
    result.textContent = `Your BMI is ${bmi.toFixed(1)} (${category}), but it could not be saved. Check your internet connection and try again.`;
  } finally {
    button.disabled = false;
    button.innerHTML = 'Calculate and save BMI <span>→</span>';
  }
});

// WATER TRACKER (TEMPORARY LOCAL STORAGE)
// WATER TRACKER (FIRESTORE CLOUD STORAGE)

let water = 0;

function localDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function updateWater() {
  $("waterTotal").textContent = water;

  $("waterProgress").style.width =
    `${Math.min(100, (water / 8) * 100)}%`;

  $("waterMessage").textContent =
    water >= 8
      ? "Great job reaching your daily water goal!"
      : `${8 - water} more ${
          8 - water === 1 ? "glass" : "glasses"
        } to reach your daily goal.`;
}

async function loadWaterHistory() {
  const user = auth.currentUser;
  const selectedDate = $("waterHistoryDate").value;
  const historyList = $("waterHistoryList");

  if (!user) {
    water = 0;
    updateWater();
    historyList.textContent = "Please log in to view your water history.";
    return;
  }

  historyList.textContent = "Loading records...";

  try {
    const waterRef = collection(
      db,
      "users",
      user.uid,
      "waterEntries"
    );

    const waterQuery = query(
      waterRef,
      where("localDate", "==", selectedDate),
      orderBy("createdAt", "asc")
    );

    const snapshot = await getDocs(waterQuery);

    historyList.innerHTML = "";

    let total = 0;

    if (snapshot.empty) {
      historyList.textContent = "No water records for this date.";
    }

    snapshot.forEach((entry) => {
      const data = entry.data();
      total += Number(data.amount) || 1;

      const row = document.createElement("div");
      row.textContent = `${data.timeLabel} — ${data.amount || 1} glass`;
      historyList.appendChild(row);
    });

    if (selectedDate === localDateKey()) {
      water = total;
      updateWater();
    }

  } catch (error) {
    console.error(error);
    historyList.textContent = "Could not load water records. Please try again.";
  }
}

$("waterHistoryDate").value = localDateKey();

$("waterHistoryDate").addEventListener(
  "change",
  loadWaterHistory
);

$("addWater").addEventListener("click", async () => {
  const user = auth.currentUser;

  if (!user) {
    $("waterMessage").textContent = "Please log in to save water records.";
    return;
  }

  try {
    const now = new Date();

    await addDoc(
      collection(db, "users", user.uid, "waterEntries"),
      {
        amount: 1,
        unit: "glass",
        localDate: localDateKey(now),
        timeLabel: now.toLocaleTimeString("en-IN", {
          hour: "2-digit",
          minute: "2-digit"
        }),
        createdAt: serverTimestamp()
      }
    );

    await loadWaterHistory();

  } catch (error) {
    console.error(error);
    $("waterMessage").textContent = "Could not save your water record.";
  }
});

loadWaterHistory();
// NUTRITION QUIZ
const questions = [
  {
    q: "Which nutrient helps build and repair body tissues?",
    a: ["Protein", "Water", "Fibre", "Vitamin C"],
    correct: 0,
    why: "Protein helps the body build and repair tissues."
  },
  {
    q: "Which is a good everyday source of dietary fibre?",
    a: ["Sugary drinks", "Whole grains", "Butter", "Candy"],
    correct: 1,
    why: "Whole grains, fruits, vegetables and beans are useful fibre sources."
  },
  {
    q: "Why does the body need water?",
    a: [
      "Only to cool the skin",
      "To replace meals",
      "To support many body functions",
      "To provide all vitamins"
    ],
    correct: 2,
    why: "Water supports temperature regulation, digestion and many other functions."
  },
  {
    q: "Which plate choice adds a variety of vitamins and minerals?",
    a: [
      "Only one food group",
      "A variety of colourful vegetables and fruits",
      "Only fried snacks",
      "Skipping meals"
    ],
    correct: 1,
    why: "Different vegetables and fruits provide a range of nutrients."
  },
  {
    q: "What is a helpful way to build a healthy habit?",
    a: [
      "Change everything overnight",
      "Choose one realistic step and repeat it",
      "Avoid all favourite foods",
      "Ignore sleep"
    ],
    correct: 1,
    why: "Small, realistic actions repeated over time are easier to maintain."
  }
];

let current = 0;
let score = 0;
let answered = false;

function renderQuestion() {
  const item = questions[current];

  answered = false;

  $("questionCount").textContent =
    `QUESTION ${current + 1} OF ${questions.length}`;

  $("scoreLabel").textContent = `SCORE: ${score}`;
  $("questionText").textContent = item.q;

  $("quizProgress").style.width =
    `${((current + 1) / questions.length) * 100}%`;

  $("quizFeedback").textContent = "";
  $("nextQuestion").disabled = true;

  $("nextQuestion").textContent =
    current === questions.length - 1
      ? "See results →"
      : "Next question →";

  $("answers").innerHTML = "";

  item.a.forEach((answer, index) => {
    const button = document.createElement("button");

    button.className = "answer";
    button.textContent = answer;

    button.addEventListener("click", () => chooseAnswer(index));

    $("answers").appendChild(button);
  });
}

function chooseAnswer(index) {
  if (answered) return;

  answered = true;

  const item = questions[current];
  const buttons = [...$("answers").children];

  buttons.forEach((button, i) => {
    button.disabled = true;

    if (i === item.correct) {
      button.classList.add("correct");
    } else if (i === index) {
      button.classList.add("wrong");
    }
  });

  if (index === item.correct) {
    score++;
    $("quizFeedback").textContent = `Correct! ${item.why}`;
  } else {
    $("quizFeedback").textContent = `Not quite. ${item.why}`;
  }

  $("scoreLabel").textContent = `SCORE: ${score}`;
  $("nextQuestion").disabled = false;
}

$("nextQuestion").addEventListener("click", () => {
  if (!answered) return;

  if (current < questions.length - 1) {
    current++;
    renderQuestion();
  } else {
    $("questionCount").textContent = "QUIZ COMPLETE";

    $("questionText").textContent =
      `You scored ${score} out of ${questions.length}.`;

    $("answers").innerHTML = "";

    $("quizFeedback").textContent =
      score === 5
        ? "Excellent work! Keep learning."
        : "Nice effort. Try again to practise what you learned.";

    $("nextQuestion").disabled = true;
    $("nextQuestion").textContent = "Completed";
  }
});

$("restartQuiz").addEventListener("click", () => {
  current = 0;
  score = 0;
  renderQuestion();
});

renderQuestion();
// RESET TODAY'S WATER RECORDS
$("resetWater").addEventListener("click", async () => {
  const user = auth.currentUser;

  if (!user) {
    $("waterMessage").textContent = "Please log in first.";
    return;
  }

  if ($("waterHistoryDate").value !== localDateKey()) {
    $("waterMessage").textContent =
      "You can only reset today's records.";
    return;
  }

  const confirmed = confirm(
    "Are you sure you want to delete all of today's water records?"
  );

  if (!confirmed) return;

  try {
    const waterRef = collection(
      db,
      "users",
      user.uid,
      "waterEntries"
    );

    const todayQuery = query(
      waterRef,
      where("localDate", "==", localDateKey())
    );

    const snapshot = await getDocs(todayQuery);

    for (const entry of snapshot.docs) {
      await deleteDoc(entry.ref);
    }

    water = 0;
    updateWater();
    await loadWaterHistory();

    $("waterMessage").textContent =
      "Today's water records have been reset.";

  } catch (error) {
    console.error(error);
    $("waterMessage").textContent =
      "Could not reset water records.";
  }
});
// SLEEP TRACKER

async function loadSleepHistory() {
  const user = auth.currentUser;
  const history = $("sleepHistory");

  if (!user) {
    history.textContent = "Please log in to view your sleep history.";
    return;
  }

  history.textContent = "Loading records...";

  try {
    const sleepRef = collection(
      db,
      "users",
      user.uid,
      "sleepEntries"
    );

    const snapshot = await getDocs(sleepRef);

    history.innerHTML = "";

    const records = snapshot.docs.map(entry => entry.data());

    records.sort((a, b) =>
      (b.createdAt?.toMillis?.() || 0) -
      (a.createdAt?.toMillis?.() || 0)
    );

    if (records.length === 0) {
      history.textContent = "No sleep records yet.";
      return;
    }

    records.slice(0, 10).forEach(record => {
      const row = document.createElement("div");
      row.textContent =
        `${record.bedtime} – ${record.wakeTime} | ${record.duration} hours | ${record.date}`;
      history.appendChild(row);
    });

  } catch (error) {
    console.error(error);
    history.textContent = "Could not load sleep records.";
  }
}

$("saveSleep").addEventListener("click", async () => {
  const user = auth.currentUser;
  const bedtime = $("sleepTime").value;
  const wakeTime = $("wakeTime").value;

  if (!user) {
    $("sleepMessage").textContent = "Please log in first.";
    return;
  }

  if (!bedtime || !wakeTime || bedtime === wakeTime) {
    $("sleepMessage").textContent =
      "Please enter valid bedtime and wake-up times.";
    return;
  }

  let start = Number(bedtime.split(":")[0]) * 60 +
              Number(bedtime.split(":")[1]);

  let end = Number(wakeTime.split(":")[0]) * 60 +
            Number(wakeTime.split(":")[1]);

  if (end < start) {
    end += 24 * 60;
  }

const durationMinutes = end - start;

if (durationMinutes > 16 * 60) {
  $("sleepMessage").textContent =
    "Please check your bedtime and wake-up time. Sleep duration cannot exceed 16 hours.";
  return;
}

const duration = (durationMinutes / 60).toFixed(1);

  try {
    const now = new Date();

    await addDoc(
      collection(db, "users", user.uid, "sleepEntries"),
      {
        bedtime,
        wakeTime,
        duration,
        date: localDateKey(now),
        createdAt: serverTimestamp()
      }
    );

    $("sleepMessage").textContent =
      `Sleep record saved! Duration: ${duration} hours.`;

    $("sleepTime").value = "";
    $("wakeTime").value = "";

    await loadSleepHistory();

  } catch (error) {
    console.error(error);
    $("sleepMessage").textContent =
      "Could not save sleep record.";
  }
});

loadSleepHistory();

// INTERACTIVE HEALTH AWARENESS LIBRARY
const awarenessTopics = {
  anaemia: {
    title: "Anaemia",
    intro: "Anaemia occurs when the blood has too little haemoglobin or too few healthy red blood cells to carry oxygen effectively. Iron deficiency is common, but it is not the only cause.",
    sections: [
      ["What it is", "Haemoglobin is a protein in red blood cells that carries oxygen. Anaemia can develop when the body cannot make enough healthy red blood cells, loses blood, or breaks red blood cells down too quickly."],
      ["Common causes", "Possible causes include low iron intake or absorption, blood loss (including heavy menstrual bleeding), low vitamin B12 or folate, pregnancy-related increased needs, inherited blood conditions and some long-term illnesses. A clinician can identify the cause."],
      ["Signs and symptoms", "Tiredness, weakness, pale skin, dizziness, headaches, shortness of breath on exertion and a fast heartbeat can occur. Some people have no obvious symptoms. Severe breathlessness, chest pain or fainting needs urgent medical assessment."],
      ["Foods that can help", "Include iron-rich foods such as lentils, chickpeas, beans, rajma, green leafy vegetables, sesame seeds, meat or fish if eaten, and iron-fortified foods. Vitamin C foods such as amla, guava, citrus fruits, tomatoes and capsicum help the body absorb plant-based iron."],
      ["Food habits to review", "Tea and coffee taken with an iron-rich meal can reduce iron absorption, so have them between meals when possible. Do not remove nutritious foods unnecessarily. Food alone may not correct anaemia if there is significant deficiency or another medical cause."],
      ["Prevention and management", "Eat a varied diet with iron, folate and vitamin B12 sources. Seek testing if symptoms or risk factors are present. Treatment depends on the cause and may include prescribed supplements or treatment of blood loss or another condition. Do not take iron tablets without medical advice."],
      ["When to seek help", "Arrange a medical check for persistent tiredness, pallor, dizziness or breathlessness. Seek urgent care for chest pain, fainting, severe breathing difficulty or heavy ongoing bleeding."]
    ]
  },
  diabetes: {
    title: "Diabetes",
    intro: "Diabetes is a long-term condition in which blood glucose (blood sugar) stays higher than it should because the body does not make enough insulin or cannot use insulin effectively.",
    sections: [
      ["How it develops", "Insulin is a hormone that helps glucose move from the blood into cells for energy. In diabetes, insulin production or action is impaired, so glucose builds up in the bloodstream."],
      ["Main types", "Type 1 diabetes is an autoimmune condition in which the body destroys insulin-producing cells; it is not caused by eating sugar and cannot currently be prevented. Type 2 diabetes involves insulin resistance and reduced insulin production. Gestational diabetes develops during pregnancy."],
      ["Signs and symptoms", "Possible symptoms include increased thirst, frequent urination, unusual tiredness, blurred vision, unexplained weight loss and slow-healing wounds. Type 2 diabetes may develop gradually with few symptoms, so screening matters for people at risk."],
      ["Foods to choose more often", "Build balanced meals with vegetables, whole fruits, pulses such as dal and chana, whole grains such as oats, ragi and whole wheat, and protein foods such as eggs, curd, fish, tofu or beans. Choose water or unsweetened drinks most often and pay attention to portions."],
      ["Foods and drinks to limit", "Limit sugary drinks, sweetened tea or coffee, sweets, frequent refined-flour snacks and highly processed foods. Whole fruit is generally a better choice than juice. No single food needs to be labelled forbidden for everyone; portions and the overall eating pattern matter."],
      ["Daily management", "Follow the treatment plan from the healthcare team. Regular physical activity, adequate sleep, not smoking, prescribed medicines and monitoring blood glucose as advised can help. Do not stop insulin or other medicines because of a diet change."],
      ["Prevention and screening", "Healthy eating, regular activity and weight support can lower the risk of type 2 diabetes for many people, but cannot guarantee prevention. Screening is important if you have risk factors or symptoms. These lifestyle steps do not prevent type 1 diabetes."],
      ["When to seek help", "Seek medical advice for symptoms or repeated high readings. Vomiting, deep or rapid breathing, confusion, severe drowsiness or very high glucose with feeling unwell can be an emergency."]
    ]
  },
  obesity: {
    title: "Obesity",
    intro: "Obesity is a complex, long-term health condition involving excess body fat that can affect health. It is influenced by many factors and is not simply a matter of willpower.",
    sections: [
      ["Why it can happen", "Contributing factors can include genetics, hormones, sleep, stress, medicines, health conditions, food environment, activity opportunities and long-term energy balance. More than one factor often plays a role."],
      ["Possible health effects", "Obesity can increase the likelihood of conditions such as type 2 diabetes, high blood pressure, heart disease, fatty liver disease, sleep apnoea, joint problems and some cancers. Risk differs from person to person."],
      ["Supportive food choices", "Choose regular, balanced meals with vegetables, whole fruit, pulses, whole grains, protein foods and suitable amounts of nuts or seeds. Home-cooked meals and mindful portions can help while still allowing cultural and personal food preferences."],
      ["Foods and habits to limit", "Consider reducing frequent sugary drinks, large portions of highly processed snacks, deep-fried foods and frequent high-sugar desserts. Avoid crash diets, skipping meals as a routine or extreme food rules; they can be difficult to sustain and may be harmful."],
      ["Movement and sleep", "Build activity gradually with walking, cycling, dancing, swimming or other enjoyable movement. Include strength-building activity when suitable. Consistent sleep and stress support also matter. Start at a safe level, especially if you have health concerns."],
      ["Healthy weight management", "A helpful plan is realistic, gradual and focused on health rather than shame. A doctor or registered dietitian can check for medical contributors, review medicines and help set an appropriate plan. BMI is only one screening measure and does not describe health on its own."],
      ["When to seek help", "Ask a healthcare professional for support if weight changes quickly, affects daily activities, or is associated with breathlessness, sleep problems, joint pain or other concerns. Avoid unverified slimming pills and extreme diets."]
    ]
  },
  malnutrition: {
    title: "Malnutrition",
    intro: "Malnutrition means an imbalance of energy or nutrients. It includes undernutrition, vitamin or mineral deficiencies, and overweight or obesity. A person can be malnourished even when their body weight looks typical.",
    sections: [
      ["Types of malnutrition", "Undernutrition includes wasting, stunting and being underweight. Micronutrient malnutrition means too little or sometimes too much of vitamins or minerals. Overnutrition can include excess energy intake and obesity."],
      ["Possible causes", "Causes may include not having enough food, a diet lacking variety, illness, infections, poor nutrient absorption, increased needs during growth or pregnancy, swallowing difficulties and social or economic barriers."],
      ["Warning signs", "Possible signs include unplanned weight loss, poor growth in children, low energy, frequent infections, slow wound healing, hair or skin changes and difficulty concentrating. Deficiencies can have specific symptoms and need assessment."],
      ["Foods for a balanced diet", "Include a mix of grains such as rice, ragi or wheat; pulses and beans; vegetables and fruits; milk, curd or suitable alternatives; eggs, fish, meat, tofu or other protein foods; and nuts or seeds. Use iodised salt in appropriate amounts."],
      ["What to limit", "Limit relying mainly on sugary drinks, packaged snacks or foods that provide energy but few nutrients. Avoid restrictive diets that remove whole food groups without a medical reason. The right amount of food depends on age, health, activity and life stage."],
      ["Prevention and management", "Offer varied, safe and adequate food; support breastfeeding and age-appropriate complementary feeding for infants; maintain food hygiene; and address illnesses that affect appetite or absorption. Treatment may require a personalised nutrition plan and medical care."],
      ["When to seek help", "Seek advice for unplanned weight loss, poor growth, persistent diarrhoea, ongoing poor appetite, weakness or suspected nutrient deficiency. Children, pregnant people and older adults may need earlier assessment."]
    ]
  }
};

function openAwarenessTopic(topicKey) {
  const topic = awarenessTopics[topicKey];
  if (!topic) return;
  $("awarenessTitle").textContent = topic.title;
  $("awarenessIntro").textContent = topic.intro;
  const content = $("awarenessContent");
  content.innerHTML = "";
  topic.sections.forEach(([heading, body]) => {
    const card = document.createElement("article");
    card.className = "awareness-info-card";
    const title = document.createElement("h4");
    title.textContent = heading;
    const paragraph = document.createElement("p");
    paragraph.textContent = body;
    card.append(title, paragraph);
    content.appendChild(card);
  });
  $("awarenessDetail").hidden = false;
  $("awarenessDetail").scrollIntoView({ behavior: "smooth", block: "start" });
}

document.querySelectorAll(".learn-open").forEach((button) => {
  button.addEventListener("click", () => openAwarenessTopic(button.dataset.topic));
});

$("awarenessBack").addEventListener("click", () => {
  $("awarenessDetail").hidden = true;
  $("learn").scrollIntoView({ behavior: "smooth", block: "start" });
});
