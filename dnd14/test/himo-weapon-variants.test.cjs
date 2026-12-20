const assert = require("node:assert/strict");
const base = require("../data/items-base.json").baseitem;
const items = require("../data/items.json").item;
const primary = require("../search/index.json").x;
const variants = require("../search/index-item.json").x;
const names = ["Daga Larga", "Sai", "Katana", "Tanto", "Bō 1,5 m", "Bō 1,8 m", "Bō 2 m", "Guadaña", "Kanabō", "Guante de Hilador", "Trabuco", "Naginata", "Tessen (War Fan)", "Kusarigama", "Guan Dao", "Meteor Hammer", "Sansetsukon", "Escudo de Bulette"];

for (const name of names) {
	const matches = base.filter(it => it.name === name && it.source === "Himo");
	assert.equal(matches.length, 1, `${name}: ficha base única`);
	assert.equal(matches[0].weapon, true, `${name}: propiedad de arma`);
	assert.equal(items.filter(it => it.name === name && it.source === "Himo").length, 0, `${name}: sin ficha duplicada`);
	for (const prefix of ["+1 ", "+2 ", "+3 ", "Silvered ", "Adamantine "]) {
		const variantName = `${prefix}${name}`;
		const found = variants.filter(it => it.n === variantName);
		assert.equal(found.length, 1, `${variantName}: variante única`);
		assert.equal(primary.filter(it => it.u === found[0].u).length, 1, `${variantName}: búsqueda general`);
	}
}
for (const name of ["Tessen (War Fan)", "Escudo de Bulette"]) {
	for (const bonus of [1, 2, 3]) {
		assert.equal(variants.filter(it => it.n === `+${bonus} ${name} (escudo)`).length, 1, `${name}: variante de escudo +${bonus}`);
	}
	assert.equal(base.find(it => it.name === name && it.source === "Himo").type, "S");
}
assert.equal(new Set(primary.map(it => it.id)).size, primary.length, "IDs de búsqueda únicos");
console.log("OK: armas de Himo y variantes del catálogo y buscador");
