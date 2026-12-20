import assert from "node:assert/strict";
import fs from "node:fs";
import "../js/parser.js";
import "../js/utils.js";
import "../js/utils-ui.js";
import "../js/utils-config.js";
import "../js/render.js";
import "../js/render-dice.js";
import "../js/hist.js";
import "../js/filter.js";
import "../js/utils-brew.js";
import {patchLoadJson} from "../node/util.js";

patchLoadJson();
const baseData = JSON.parse(fs.readFileSync("data/items-base.json", "utf8"));
baseData.baseitem = baseData.baseitem.filter(it => it.source === "Himo" && it.weapon);
const variants = await Renderer.item.getAllIndexableItems(JSON.parse(fs.readFileSync("data/magicvariants.json", "utf8")), baseData);
for (const base of baseData.baseitem) {
	for (const prefix of ["+1 ", "+2 ", "+3 ", "Silvered ", "Adamantine "]) {
		const variant = variants.find(it => it.name === `${prefix}${base.name}` && it._baseSource === "Himo");
		assert.ok(variant, `Falta ${prefix}${base.name}`);
		assert.equal(variant.dmg1, base.dmg1);
		assert.deepEqual(variant.entries, base.entries);
		assert.equal(variant.type, base.type);
	}
}
for (const name of ["Tessen (War Fan)", "Escudo de Bulette"]) {
	const weapon = variants.find(it => it.name === `+1 ${name}` && it._baseSource === "Himo");
	const shield = variants.find(it => it.name === `+1 ${name} (escudo)` && it._baseSource === "Himo");
	assert.equal(weapon.bonusWeapon, "+1");
	assert.equal(shield.bonusAc, "+1");
	assert.equal(weapon.ac, shield.ac);
}
console.log("OK: generación de variantes y conservación de reglas");
