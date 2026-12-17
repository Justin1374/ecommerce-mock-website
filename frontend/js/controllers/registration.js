import { API_BASE_URL } from "../config/api";

const AUTH_API = `${API_BASE_URL}/api/auth`;
const CART_API = `${API_BASE_URL}/api/cart`;

function saveSession(data) {
  localStorage.setItem("authToken", data.token);
  localStorage.setItem("currentUser", JSON.stringify(data.user));
}

async function mergeGuestCart(token) {
  const guestId = localStorage.getItem("guestSessionId");
  if (!token || !guestId) return;

  try {
    const resp = await fetch(`${CART_API}/merge`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "X-Guest-Session-Id": guestId,
      },
    });
    if (resp.ok) {
      localStorage.removeItem("guestSessionId");
    }
  } catch (err) {
    console.error("Failed to merge guest cart:", err);
  }
}

function showError(elementId, message) {
  const el = document.getElementById(elementId);
  if (el) {
    el.textContent = message;
    el.style.display = "block";
  } else {
    console.error("Form error:", message);
    alert(message);
  }
}

let mode = "signIn";

const signInBtn = document.getElementById("signInMode");
const registerBtn = document.getElementById("registerMode");
const registerInfoSubmit = document.getElementById("registerInfoSubmit")

const registerForm = document.getElementById("registerForm");
const signInForm = document.getElementById("signInForm");

function signInMode(){
    mode = "signIn";
    registerInfoSubmit.textContent = "Sign In";
    signInForm.classList.remove("hidden");
    registerForm.classList.add("hidden");
}

function registerMode(){
    mode = "register";
    registerInfoSubmit.textContent = "Register";   
    registerForm.classList.remove("hidden");
    signInForm.classList.add("hidden"); 
}

signInBtn.addEventListener("click", signInMode)
registerBtn.addEventListener("click",registerMode)


    //const signInForm = document.getElementById("signInForm");
    //Get info from form
    signInForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    const payload = {
      email: document.getElementById("signInEmail").value.trim(),
      password: document.getElementById("signInPassword").value,
    };

    try {
      const response = await fetch(`${AUTH_API}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        showError("signInError", data.error || "Failed to sign in.");
        return;
      }

      saveSession(data);
      await mergeGuestCart(data.token);
      if (data.user && data.user.role === "admin") {
        window.location.href = "/admin/dashboard.html";
      } else {
        window.location.href = "/catalog.html";
      }
    } catch (err) {
      console.error("Sign-in error:", err);
      showError("signInError", "Could not connect to the server.");
    }
    })



   // const registerForm = document.getElementById("registerForm");
    //Get info from form
    registerForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    const payload = {
      first_name: document.getElementById("registerFirstName").value.trim(),
      last_name: document.getElementById("registerLastName").value.trim(),
      email: document.getElementById("registerEmail").value.trim(),
      password: document.getElementById("registerPassword").value,
    };

    try {
      const response = await fetch(`${AUTH_API}/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        showError("registerError", data.error || "Failed to sign in.");
        return;
      }

      saveSession(data);
      sessionStorage.setItem("saveDefaultsOnCheckout", "true");
      await mergeGuestCart(data.token);
      window.location.href = "/catalog.html";
    } catch (err) {
      console.error("Registration error:", err);
      showError("registerError", "Could not connect to the server.");
    }
    })