const express = require("express");
const axios = require("axios");
const cheerio = require("cheerio");
const npid = require("npid");

const app = express();
const PORT = process.env.PORT || 1337;

// Solo pagine Amazon: prima qualunque URL veniva scaricato dal server (SSRF)
const AMAZON_HOST = /^(www\.)?amazon\.(com|ca|com\.mx|com\.br|co\.uk|de|fr|it|es|nl|se|pl|com\.be|com\.tr|ae|sa|eg|in|co\.jp|sg|com\.au)$/i;

function parseWishList(html, regionUrl) {
  // Variabili locali: prima erano globali e richieste concorrenti si mescolavano
  const $ = cheerio.load(html);
  const items = $("#g-items");
  if (!items.length) {
    throw new Error("lista non trovata");
  }

  const title = [];
  const url = [];
  const price = [];
  const image = [];

  items.find("h2 a").each((_, el) => {
    title.push($(el).attr("title"));
    url.push(regionUrl + $(el).attr("href"));
  });

  items.find("li").each((_, el) => {
    const p = Number($(el).attr("data-price"));
    price.push(Number.isFinite(p) ? p : 0);
  });

  items.find("img").each((_, el) => {
    image.push($(el).attr("src"));
  });

  const total = price.reduce((sum, p) => sum + p, 0);
  const data_store = [{
    name_wish_list: $("#profile-list-name").html(),
    number_list: $("#viewItemCount").val(),
    total_price: total.toFixed(2)
  }];

  for (let i = 0; i < title.length; i++) {
    data_store.push({
      title: title[i],
      price: price[i],
      image: image[i],
      url: url[i]
    });
  }
  return data_store;
}

app.get("/", (req, res) => {
  res.status(200).send("Benvenuto in AmazonWishListWrapper!");
});

app.get("/get", async (req, res) => {
  let target;
  try {
    target = new URL(req.query.url);
  } catch {
    return res.status(400).send([{ error: "Link Errato" }]);
  }
  if (target.protocol !== "https:" || !AMAZON_HOST.test(target.hostname)) {
    return res.status(400).send([{ error: "Sono accettati solo link di liste Amazon" }]);
  }

  try {
    const response = await axios.get(target.href, { timeout: 20000, maxRedirects: 3 });
    res.send(parseWishList(response.data, target.origin));
  } catch (error) {
    console.log(error.message);
    // Prima in caso di errore di rete la richiesta restava appesa senza risposta
    res.status(404).send([{ error: "Link Errato" }]);
  }
});

module.exports = { app, parseWishList };

if (require.main === module) {
  try {
    const pid = npid.create("/tmp/AmazonWishListWrapper.pid");
    pid.removeOnExit();
  } catch (err) {
    console.log(err);
    process.exit(1);
  }
  console.log("port: " + PORT);
  console.log("-----");
  app.listen(PORT);
}
