//Create header
const header = document.createElement("header");
header.innerHTML = `
<div class="headerSection" id="brandingSection">
    <img>
    <p id="websiteTitle"><a href="/index.html">Studio Seam</a></p>
</div>
    
<div class="headerSection" id="navSection">
    <button class="navBtn" onclick="window.location.href='/catalog.html'">Shop</button>
    <button class="navBtn" onclick="window.location.href='/index.html'">Home</button>
    
</div>

<div class="headerSection" id="userSection">
    <button id="accountOptions" onclick="window.location.href='/account.html'"><img src="resources/images/accountIcon.png"></button>
    <button id="registerBtn" onclick="window.location.href='/registration.html'">Sign-in</button>
    <button id="cartBtn" onclick="window.location.href='/cartView.html'"><img src="resources/images/cartIcon.png"></button>
</div>
`
//In memory cart
let cart = [];

function syncRegisterButton() {
    const registerBtn = document.getElementById("registerBtn");
    if (!registerBtn) return;

    const isSignedIn = Boolean(localStorage.getItem("authToken"));
    registerBtn.style.display = isSignedIn ? "none" : "";
}

//Add header to document once its fully loaded
document.addEventListener('DOMContentLoaded', () => {
  document.body.prepend(header);
  syncRegisterButton();
});

window.addEventListener("storage", syncRegisterButton);

