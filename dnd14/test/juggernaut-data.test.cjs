const assert = require("node:assert/strict");

const classIndex = require("../data/class/index.json");
const {class: [juggernaut], classFeature, subclass, subclassFeature} = require("../data/class/class-juggernaut.json");
const subclassLookup = require("../data/generated/gendata-subclass-lookup.json");
const search = require("../search/index.json");

assert.equal(classIndex.juggernaut, "class-juggernaut.json");
assert.equal(juggernaut.source, "HMBA");
assert.deepEqual(juggernaut.hd, {number: 1, faces: 12});
assert.deepEqual(juggernaut.multiclassing.requirements, {str: 13, con: 13});
assert.deepEqual(juggernaut.classTableGroups[0].colLabels, ["Battlecries"]);
assert.deepEqual(juggernaut.classTableGroups[0].rows.flat(), [2, 2, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 6, 6, 6, 7, 7, 7, 8]);
assert.deepEqual([...new Set(classFeature.map(it => it.level))], Array.from({length: 20}, (_, i) => i + 1));
assert.deepEqual(juggernaut.classFeatures, classFeature.map(it => [it.name, it.className, it.classSource, it.level, it.source].join("|")));

const getLevels = name => classFeature.filter(it => it.name === name).map(it => it.level);
assert.deepEqual(getLevels("Ability Score Improvement"), [4, 8, 12, 16, 19]);
assert.deepEqual(getLevels("Ideal de Juggernaut"), [3]);
assert.deepEqual(getLevels("Ideal Feature"), [7, 11, 15]);
assert.deepEqual(classFeature.find(it => it.name === "Multiataque").entries, ["Ejerces la violencia 2 veces."]);

assert.deepEqual(subclass.map(it => it.shortName), ["Defender", "Ravager", "Giantslayer", "Dreadnought", "Sanguinario"]);
assert.equal(subclassFeature.length, 20);
const sourceId = search.m.s.HMBA;
assert.notEqual(sourceId, undefined);
assert.equal(search.x.filter(it => it.u === "juggernaut_hmba" && it.s === sourceId).length, 1);
for (const ideal of subclass) {
	const features = subclassFeature.filter(it => it.subclassShortName === ideal.shortName);
	assert.deepEqual(features.map(it => it.level), [3, 7, 11, 15]);
	assert.deepEqual(ideal.subclassFeatures, features.map(it => [
		it.name, it.className, it.classSource, it.subclassShortName, it.subclassSource, it.level, it.source,
	].join("|")));
	assert.equal(subclassLookup.HMBA.Juggernaut.HMBA[ideal.shortName].name, ideal.name);
	const hash = `juggernaut_hmba,state:sub_${ideal.shortName.toLowerCase()}_hmba=b1`;
	assert.equal(search.x.filter(it => it.u === hash && it.s === sourceId).length, 1);
}
assert.equal(subclassFeature.find(it => it.name === "Bloodsense").level, 7);
assert.equal(subclassFeature.find(it => it.name === "Escape Brumoso").level, 15);

const defender = subclassFeature.filter(it => it.subclassShortName === "Defender");
assert.deepEqual(defender.map(it => it.name), ["Defender", "Refugio", "Bastión", "Hospicio"]);
assert.equal(defender[0].entries[1].name, "Sacrificio de Vida");
assert.match(defender[1].entries[0], /checks de Medicina como bonus/);
assert.match(defender[3].entries[0], /\{@spell revivify\} una vez al día sin gastar componentes/);

console.log("PASS: Juggernaut progression, five HMBA ideals, and search.");
