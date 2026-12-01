//Create header
const header = document.createElement("header");
header.innerHTML = `
<div class="headerSection" id="brandingSection">
    <img>
    <p id="websiteTitle"><a href="/frontend/index.html">Website Name</a></p>
</div>
    
<div class="headerSection" id="navSection">
    <button class="navBtn" onclick="window.location.href='/frontend/catalog.html'">Shop</button>
    <button class="navBtn">About</button>
    <button class="navBtn">Contact</button>
</div>

<div class="headerSection" id="userSection">
    <button id="accountOptions" onclick="window.location.href='/frontend/account.html'"><img src="resources/images/accountIcon.png"></button>
    <button id="registerBtn" onclick="window.location.href='/frontend/registration.html'">Sign-in</button>
    <button id="cartBtn" onclick="window.location.href='/frontend/cartView.html'"><img src="resources/images/cartIcon.png"></button>
</div>
`


//Add header to document once its fully loaded
document.addEventListener('DOMContentLoaded', () => {
  document.body.prepend(header);
});

//In memory cart
let cart = [];

//In memory purchase history