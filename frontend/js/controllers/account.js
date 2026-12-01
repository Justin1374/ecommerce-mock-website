//Dynamically change contents of the info display screen based on selected side menu button
let currentView = null;

//Make listeners for each side menu button
//When clicked it hides all child elements of infoDisplay that dotn have the associated class
//It makes its class visible
//uses .hidden class to hide and reveal page views
const infoDisplay = document.getElementById("infoDisplay");

const overview = document.getElementById("overview");
const personalInfo = document.getElementById("personalInfo");
const orderHistory = document.getElementById("orderHistory");
const paymentInfo = document.getElementById("paymentInfo");

overview.addEventListener("click", switchToOverview);
personalInfo.addEventListener("click", switchToPersonalInfo);
orderHistory.addEventListener("click", switchToOrderHistory);
paymentInfo.addEventListener("click", switchToPaymentInfo);

function switchToOverview(){
    const views = infoDisplay.children;
    for(const view of views){
        if(view.classList.contains("overview")){
            view.classList.remove("hidden");
        }
        else{
            view.classList.add("hidden");
        }
    }
}

function switchToPersonalInfo(){
    const views = infoDisplay.children;
    for(const view of views){
        if(view.classList.contains("personalInfo")){
            view.classList.remove("hidden");
        }
        else{
            view.classList.add("hidden");
        }
    }
}

function switchToOrderHistory(){
    const views = infoDisplay.children;
    for(const view of views){
        if(view.classList.contains("orderHistory")){
            view.classList.remove("hidden");
        }
        else{
            view.classList.add("hidden");
        }
    }
}

function switchToPaymentInfo(){
    const views = infoDisplay.children;
    for(const view of views){
        if(view.classList.contains("paymentInfo")){
            view.classList.remove("hidden");
        }
        else{
            view.classList.add("hidden");
        }
    }
}

//Fill out payment info
async function fillPaymentInfo(paymentObject){
    document.getElementById("paymentMethod").textContent = paymentObject.paymentMethod || "";
    document.getElementById("shippingAddress").textContent = paymentObject.shippingAddress || "";
}

//Create order card
async function createOrderCard(orderObject){
    const card = document.createElement("tr");
    card.classList.add("orderCardRow");
    card.innerHTML = `
        <td class="orderNum">#1024</td>
        <td class="date" >Nov 20, 2025</td>
        <td class="total">$263.97</td>
        <td>
            <span class="status">Shipped</span>
        </td>
    `

    card.querySelector(".orderNum").textContent = "#" + (orderObject.orderNum || "N/A");
    card.querySelector(".date").textContent = orderObject.date || "N/A";
    card.querySelector(".total").textContent = "$" + (orderObject.total || 0.00);
    const status = card.querySelector(".status").textContent = orderObject.status || "N/A";

    if(status.textContent.contains("Not Shipped")){
        status.style.color = "red";
    }
    else{
        status.style.color = "green";
    }
}