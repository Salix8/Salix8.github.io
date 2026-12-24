import {readJson} from "../../node/util.js";
import {getHomebrewBooks} from "../../node/generate-homebrew-books.js";

const SOURCES = ["Himo", "GdR", "BEP", "CdU", "eAdlO", "CC", "BdA", "Myc"];
const books = getHomebrewBooks();

globalThis.VetoolsConfig = {get: () => "classic"};

describe("Published homebrew manuals", () => {
	it("keeps all eight reader files and the Books and navigation indexes in sync", () => {
		const {book: index} = readJson("data/books.json");
		const {book: nav} = readJson("data/generated/gendata-nav-adventure-book-index.json");
		expect(books.map(({book}) => book.id)).toEqual(SOURCES);

		for (const {book, body} of books) {
			expect(index.filter(it => it.id === book.id)).toEqual([book]);
			expect(nav.find(it => it.id === book.id)).toMatchObject({name: book.name, group: "homebrew"});
			expect(readJson(`data/book/book-${book.id.toLowerCase()}.json`)).toEqual(body);
			expect(book.contents.map(it => it.name)).toEqual(body.data.map(it => it.name));
		}
	});

	it("puts classes before backgrounds and links subclasses through their parent class", () => {
		const {body: {data}} = books.find(({book}) => book.id === "Himo");
		expect(data.map(it => it.name)).toEqual([
			"Razas", "Clases y subclases", "Trasfondos", "Equipo",
			"Opciones de personalización", "Conjuros", "Condiciones y enfermedades", "Tablas",
		]);
		const classes = data[1].entries[0].items;
		expect(data[1].entries[0].columns).toBe(3);
		const parent = classes.find(it => it.entries?.[0] === "{@class Fighter|PHB}");
		expect(parent.entries[1].collapseLabel).toBe("Opciones de Fighter");
		expect(parent.entries[1].items).toContain("{@subclass Penitente|Fighter|PHB|Himo|Penitente}");
		expect(parent.entries[1].columns).toBeUndefined();
		expect(data[2].entries[0].items).toHaveLength(8);
		const html = Renderer.get().render(data[1]);
		expect(html).toContain("ve-columns-3");
		expect(html).toContain("ve-rd__list-catalogue-groups");
		expect(html).toMatch(/<li[^>]*><a href="classes\.html#[^"]+_himo"[^>]*>Ranger \(Himo\)<\/a><\/li>/);
		expect(html).toMatch(/href="classes\.html#fighter_phb"[^>]*>Fighter<\/a><\/p><details class="ve-rd__list-disclosure" open><summary><span[^>]*>Opciones de Fighter<\/span><\/summary><ul/);
		expect(html).not.toContain("Ver ficha de");
		expect(html).toMatch(/href="classes\.html#fighter_phb,state:sub_penitente_himo=b1"[^>]*>Penitente<\/a>/i);
	});

	it("nests Bugfolk subraces under the main race with their original links", () => {
		const {body: {data}} = books.find(({book}) => book.id === "Himo");
		const races = data[0].entries[0].items;
		expect(data[0].entries[0].columns).toBe(3);
		const bugfolk = races.find(it => it.entries?.[0] === "{@race Bugfolk|Himo}");
		expect(bugfolk.entries[1]).toMatchObject({
			collapseLabel: "Opciones de Bugfolk",
			items: ["Avispa", "Escarabajo", "Hormiga", "Mantis", "Polilla"].map(name => `{@race Bugfolk (${name})|Himo}`),
		});
		expect(races).not.toContain("{@race Bugfolk (Mantis)|Himo}");
		expect(Renderer.get().render(data[0])).toMatch(/href="races\.html#bugfolk_himo"[^>]*>Bugfolk<\/a><\/p><details class="ve-rd__list-disclosure" open>/);
	});

	it("links the complete spell and creature lists using their catalog identities", () => {
		const spellGroups = books.find(({book}) => book.id === "GdR").body.data[0].entries;
		const spells = readJson("data/spells/spells-gdr.json").spell;
		const levels = [...new Set(spells.map(it => it.level))].sort((a, b) => a - b);
		expect(spellGroups.map(it => it.name)).toEqual(levels.map(level => level === 0 ? "Trucos" : `Nivel ${level}`));
		for (const [i, level] of levels.entries()) {
			expect(new Set(spellGroups[i].entries[0].items))
				.toEqual(new Set(spells.filter(it => it.level === level).map(it => `{@spell ${it.name}|${it.source}}`)));
		}

		for (const file of readJson("homebrew/index.json").toImport) {
			const pack = readJson(`homebrew/${file}`);
			for (const source of pack._meta.sources) {
				if (!SOURCES.includes(source.json)) continue;
				const bestiary = books.find(({book}) => book.id === source.json).body.data.find(it => it.name === "Bestiario");
				const monsters = pack.monster.filter(it => it.source === source.json);
				const links = bestiary.entries[0].items;
				if (source.json === "Myc") expect(bestiary.entries[0].columns).toBe(3);
				if (source.json === "CdU") expect(bestiary.entries[0].columns).toBeUndefined();
				expect(links).toHaveLength(monsters.length);
				expect(new Set(links)).toEqual(new Set(monsters.map(it => `{@creature ${it.name}|${it.source}}`)));
			}
		}
	});
});
