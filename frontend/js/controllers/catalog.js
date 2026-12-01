//Display current values of price range filters
document.querySelectorAll('.priceSlider').forEach((slider) => {
    const valueDisplay = slider.parentElement.querySelector('.slider-value');

    slider.addEventListener('input', () => {
      valueDisplay.textContent = slider.value;
    });
  });

//Create product view popup
async function createProductCard(productObject) {
  const pCard = document.createElement("div");
  pCard.classList.add("productViewCard");
  pCard.innerHTML = `
                <button class="closeProductCard">X</button>
                <div class="productInfo">
                    <div class="productCardImgContainer">
                        <img class="productCardImg" src="resources/images/productImg/greySweater.png">
                    </div>
                    
                </div>
                <div class="orderInfo">
                    <div class="productCardInfoContainer">
                        <p class="productCardTitle">Title</p>
                        <p class="productCardBrand">Brand</p>
                        <p class="productCardPrice">$0.00</p>
                    </div>
                    <p class="productDescription">
                        Random description of the item, should be decently long to fill up space.
                    </p>
                    <p class="stockInfo"><span class="productCardStock">In Stock</span> (<span class="qty">35</span> remaining)</p>

                    <div class="orderSelect">
                        <div class="quantitySelectContainer">
                            <button type="button" id="quantityDown">−</button>
                                <input class="quantitySelect" type="number" min="1" max="100" value="1">
                            <button type="button" id="quantityUp">+</button>
                        </div>
                        <button class="addOrderToCart">Add to Cart</button>
                    </div>
                </div>

`;

  const title = pCard.querySelector(".productCardTitle");
  const brand = pCard.querySelector(".productCardBrand");
  const price = pCard.querySelector(".productCardPrice");
  const description = pCard.querySelector(".productDescription");

  //Fill out information
  title.textContent = productObject.title;
  brand.textContent = productObject.brand;
  price.textContent = productObject.price;
  description.textContent = productObject.description;



  //Actual number of items in stock
  const qty = pCard.querySelector(".qty");
  qty.textContent = productObject.qty;

  //Stock status (In or Out of stock)
  const productCardStock = pCard.querySelector(".productCardStock");
  if(productObject.qty > 0){
    productCardStock.textContent = "In Stock";
    productCardStock.style.color = "green";
  }
  else{
    productCardStock.textContent = "Out of Stock";
    productCardStock.style.color = "red";
  }

  //Add to cart
  const addOrderToCart = pCard.querySelector(".addOrderToCart");
  addOrderToCart.addEventListener("click", addToCart)

  //Close productCard
  const closeProductCard = pCard.querySelector(".closeProductCard");
  closeProductCard.addEventListener("click", () => {
    document.querySelector(".productViewCard").remove();
  })

  const numberInput = pCard.querySelector(".quantitySelect");

  pCard.querySelector("#quantityUp").addEventListener("click", () => {
    numberInput.stepUp();
  });

  pCard.querySelector("#quantityDown").addEventListener("click", () => {
    numberInput.stepDown();
  });

  document.body.appendChild(pCard);

}

function addToCart(){
  console.log("Added to cart")
}

