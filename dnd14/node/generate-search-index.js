import fs from "fs";
import {Command} from "commander";
import "../js/parser.js";
import "../js/utils.js";
import "../js/utils-ui.js";
import "../js/utils-config.js";
import "../js/render.js";
import "../js/render-dice.js";
import "../js/hist.js";
import "../js/filter.js";
import "../js/utils-brew.js";
import * as utS from "./util-search-index.js";
import {Timer} from "./util.js";

const program = new Command()
	.option("--partnered", `If the partnered content index is to be generated.`)
	.option("--minify", `If the output should be compacted for deployment.`)
;

program.parse(process.argv);
const params = program.opts();

const getJsonString = (data) => {
	if (params.minify) return JSON.stringify(data);
	return `${JSON.stringify(data, null, "\t")}\n`;
};

async function pMain () {
	const t = Timer.start();

	console.log("##### Creating primary index... #####");
	const index = await utS.UtilSearchIndex.pGetIndex();
	const baseData = JSON.parse(fs.readFileSync("data/items-base.json", "utf8"));
	const himoWeapons = baseData.baseitem.filter(it => it.source === "Himo" && it.weapon);
	const variants = await Renderer.item.getAllIndexableItems(
		JSON.parse(fs.readFileSync("data/magicvariants.json", "utf8")),
		{...baseData, baseitem: himoWeapons},
	);
	const indexed = new Set(index.x.map(it => `${it.c}|${it.u}`));
	let nextId = Math.max(...index.x.map(it => it.id)) + 1;
	let nextSourceId = Math.max(...Object.values(index.m.s)) + 1;
	for (const variant of variants) {
		const url = UrlUtil.encodeForHash([variant.name, variant.source]);
		const key = `${Parser.CAT_ID_ITEM}|${url}`;
		if (indexed.has(key)) continue;
		if (index.m.s[variant.source] == null) index.m.s[variant.source] = nextSourceId++;
		index.x.push({id: nextId++, c: Parser.CAT_ID_ITEM, u: url, s: index.m.s[variant.source], h: 1, n: variant.name.toAscii(), ...(variant.page != null ? {p: variant.page} : {})});
		indexed.add(key);
	}
	fs.writeFileSync("search/index.json", getJsonString(index), "utf8");
	console.log("##### Creating secondary indexes... #####");
	const indexAdditionalItems = await utS.UtilSearchIndex.pGetIndexAdditional(Parser.CAT_ID_ITEM);
	fs.writeFileSync("search/index-item.json", getJsonString(indexAdditionalItems), "utf8");
	console.log("##### Creating alternate index: Spells... #####");
	const indexAltSpells = await utS.UtilSearchIndex.pGetIndexAlternate("spell");
	fs.writeFileSync("search/index-alt-spell.json", getJsonString(indexAltSpells), "utf8");
	console.log("##### Creating Foundry index... #####");
	const indexFoundry = await utS.UtilSearchIndex.pGetIndexFoundry();
	fs.writeFileSync("search/index-foundry.json", getJsonString(indexFoundry), "utf8");

	if (params.partnered) {
		console.log("##### Creating partnered content index... #####");
		const indexPartnered = await utS.UtilSearchIndex.pGetIndexPartnered();
		fs.writeFileSync("search/index-partnered.json", getJsonString(indexPartnered), "utf8");
	}

	console.log(`Created indexes in ${Timer.stop(t)}`);
}

export default pMain();
