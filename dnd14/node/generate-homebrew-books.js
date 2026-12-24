import fs from "node:fs";
import "../js/parser.js";
import "../js/utils.js";
import "../js/render.js";
import {readJson} from "./util.js";

const SOURCES = ["Himo", "GdR", "BEP", "CdU", "eAdlO", "CC", "BdA", "Myc"];
const sortByName = (a, b) => SortUtil.ascSortLower(a.name, b.name);
const MIN_ITEMS_FOR_COLUMNS = 8;
const MIN_ITEMS_FOR_THREE_COLUMNS = 15;

function readIndexedFiles (dir) {
	const index = readJson(`data/${dir}/index.json`);
	return [...new Set(Object.values(index))].map(file => readJson(`data/${dir}/${file}`));
}

function getCatalogue () {
	const {race} = DataUtil.race.getPostProcessedSiteJson(readJson("data/races.json"), {isAddBaseRaces: true});
	const site = [
		{race},
		...readIndexedFiles("class"),
		...readIndexedFiles("spells"),
		...readIndexedFiles("bestiary"),
		...["backgrounds", "items-base", "items", "feats", "optionalfeatures", "variantrules", "conditionsdiseases", "tables"]
			.map(file => readJson(`data/${file}.json`)),
	];
	const brew = readJson("homebrew/index.json").toImport
		.filter(file => !/^https?:\/\//i.test(file))
		.map(file => readJson(`homebrew/${file}`));
	return {site, brew};
}

function getLink (tag, {name, source}, displayName) {
	return `{@${tag} ${name}|${source}${displayName ? `|${displayName}` : ""}}`;
}

function getList (items, {maxColumns = 3, collapseLabel, isGrouped = false} = {}) {
	if (!items.length) return [];

	const minItemsForThreeColumns = isGrouped ? MIN_ITEMS_FOR_COLUMNS : MIN_ITEMS_FOR_THREE_COLUMNS;
	const columns = Math.min(maxColumns, items.length >= minItemsForThreeColumns ? 3 : items.length >= MIN_ITEMS_FOR_COLUMNS ? 2 : 1);
	const style = [columns > 1 && "list-catalogue", isGrouped && "list-catalogue-groups"].filter(Boolean).join(" ");
	return [{
		type: "list",
		...(columns > 1 ? {columns} : {}),
		...(style ? {style} : {}),
		...(collapseLabel ? {collapseLabel, isOpen: true} : {}),
		items,
	}];
}

function getSpellEntries (spells, {isGroupedByLevel}) {
	if (!isGroupedByLevel) return getList(spells.sort(sortByName).map(spell => getLink("spell", spell)));

	const byLevel = Map.groupBy(spells, spell => spell.level);
	return [...byLevel.entries()].sort(([a], [b]) => a - b).map(([level, spellsAtLevel]) => ({
		type: "entries",
		name: level === 0 ? "Trucos" : `Nivel ${level}`,
		entries: getList(spellsAtLevel.sort(sortByName).map(spell => getLink("spell", spell))),
	}));
}

function getGroupEntry (tag, entity, childLinks) {
	if (!childLinks.length) return getLink(tag, entity);

	return {
		type: "entries",
		entries: [
			getLink(tag, entity),
			...getList(childLinks, {
				maxColumns: 1,
				collapseLabel: `Opciones de ${entity.name}`,
			}),
		],
	};
}

function getRaceEntries (races, allRaces) {
	const byParent = new Map();
	const baseByIdentity = new Map(allRaces
		.filter(race => !race._baseName)
		.map(race => [UrlUtil.encodeForHash([race._rawName ?? race.name, race.source]), race]));

	for (const race of races) {
		const key = UrlUtil.encodeForHash([race._baseName ?? race._rawName ?? race.name, race._baseSource ?? race.source]);
		if (!byParent.has(key)) byParent.set(key, {base: baseByIdentity.get(key), children: []});
		if (race._baseName) byParent.get(key).children.push(race);
	}

	return getList([...byParent.values()]
		.sort((a, b) => sortByName(a.base ?? a.children[0], b.base ?? b.children[0]))
		.flatMap(({base, children}) => {
			const links = children.sort(sortByName).map(race => getLink("race", race));
			if (!base) return links;
			return [getGroupEntry("race", base, links)];
		}), {isGrouped: true});
}

function getClassEntries (classes, subclasses) {
	const byParent = new Map();
	const getGroup = (name, source) => {
		const key = UrlUtil.encodeForHash([name, source]);
		if (!byParent.has(key)) byParent.set(key, {name, source, subclasses: []});
		return byParent.get(key);
	};
	classes.forEach(cls => getGroup(cls.name, cls.source));
	subclasses.forEach(sc => getGroup(sc.className, sc.classSource).subclasses.push(sc));

	return getList([...byParent.values()].sort(sortByName).map(cls => {
		const subclassLinks = cls.subclasses.sort(sortByName).map(sc =>
			`{@subclass ${sc.shortName}|${sc.className}|${sc.classSource}|${sc.source}|${sc.name}}`,
		);
		return getGroupEntry("class", cls, subclassLinks);
	}), {isGrouped: true});
}

export function getHomebrewBooks () {
	const {site, brew} = getCatalogue();
	const brewMeta = new Map(brew.flatMap(doc => (doc._meta?.sources ?? []).map(source => [source.json, source])));
	const documents = [...site, ...brew];

	return SOURCES.map(source => {
		const getEntities = prop => {
			const seen = new Set();
			return documents.flatMap(doc => doc[prop] ?? []).filter(ent => {
				if (ent.source !== source || !ent.name) return false;
				const key = UrlUtil.encodeForHash([ent.name, ent.className ?? "", ent.classSource ?? ""]);
				if (seen.has(key)) return false;
				seen.add(key);
				return true;
			});
		};
		const getLinks = (prop, tag = prop) => getEntities(prop).sort(sortByName).map(ent => getLink(tag, ent));
		const data = [
			["Razas", getRaceEntries(getEntities("race"), documents.flatMap(doc => doc.race ?? []))],
			["Clases y subclases", getClassEntries(getEntities("class"), getEntities("subclass"))],
			["Trasfondos", getList(getLinks("background"))],
			["Equipo", getList([...new Set([...getLinks("baseitem", "item"), ...getLinks("item")])].sort(SortUtil.ascSortLower))],
			["Opciones de personalización", [
				["Dotes", getLinks("feat")],
				["Otras opciones y rasgos", getLinks("optionalfeature", "optfeature")],
			].filter(([, links]) => links.length).map(([name, links]) => ({type: "entries", name, entries: getList(links)}))],
			["Reglas", getList(getLinks("variantrule"))],
			["Conjuros", getSpellEntries(getEntities("spell"), {isGroupedByLevel: source === "GdR"})],
			["Condiciones y enfermedades", getList([...getLinks("condition"), ...getLinks("disease")])],
			["Tablas", getList([...getLinks("table"), ...getLinks("tableGroup", "table")])],
			["Bestiario", getList(getLinks("monster", "creature"))],
		].filter(([, entries]) => entries.length).map(([name, entries]) => ({type: "section", name, entries}));

		if (!data.length) throw new Error(`The book for source "${source}" has no entries.`);

		const name = brewMeta.get(source)?.full ?? Parser.sourceJsonToFull(source);
		if (name === source) throw new Error(`Missing book title for source "${source}".`);

		return {
			book: {
				name,
				id: source,
				source,
				group: "homebrew",
				contents: data.map(({name}) => ({name})),
			},
			body: {data},
		};
	});
}

export function generateHomebrewBooks () {
	const books = getHomebrewBooks();
	const indexPath = "data/books.json";
	const index = readJson(indexPath);
	const byId = new Map(books.map(({book}) => [book.id, book]));
	const originalIds = new Set(index.book.map(book => book.id));
	index.book = [
		...index.book.map(book => byId.get(book.id) ?? book),
		...books.map(({book}) => book).filter(book => !originalIds.has(book.id)),
	];

	for (const {book, body} of books) {
		fs.writeFileSync(`data/book/book-${book.id.toLowerCase()}.json`, CleanUtil.getCleanJson(body));
	}
	fs.writeFileSync(indexPath, CleanUtil.getCleanJson(index));
	console.log(`Generated ${books.length} homebrew books.`);
}

if (import.meta.main) generateHomebrewBooks();
