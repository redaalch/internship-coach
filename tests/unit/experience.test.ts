import assert from "node:assert/strict";
import test from "node:test";
import { sectionGroups } from "../../src/lib/cv/cv-entry-groups.ts";
import { moveSectionItem } from "../../src/lib/cv/cv-sections.ts";
import { confirmExperience, experienceMethods, restoreExperience, reviewExperience, updateExperienceSources } from "../../src/lib/cv/experience.ts";

const original = "My teammate built the API. I tested the endpoints and documented the failures.";

test("files an unlabelled opening bio under Profile and removes an exact repeated contact row", () => {
  const contact = "555-010-0199  sample@example.com";
  const bio = "Experienced project manager offering five years of software delivery experience.";
  const { sections } = reviewExperience("pdf", [
    "Example Student, PMP", contact, "", "PROJECT MANAGER", "", "", bio,
    "Coordinates design and delivery with test teams.", "Career Progression", "Example Lab | Project Manager",
    "June 2024 – Present", "I tested the release.", "Skills", "Python, SQL", contact,
  ].join("\n"));
  const profile = sections.find(section => section.kind === "summary");
  assert.deepEqual(profile?.items.map(item => item.wording), ["PROJECT MANAGER\n" + bio + "\nCoordinates design and delivery with test teams."]);
  assert.equal(sections.flatMap(section => section.items).flatMap(item => item.wording.split("\n")).filter(line => line === contact).length, 1);
});

test("keeps MS Project under skills and separates labelled job context from role details", () => {
  const description = "Description: The lab makes instruments for field tests.";
  const tools = "Environnement technique :\nBack-end : Node.js\nOutils : Git, Maven";
  const { sections } = reviewExperience("pdf", [
    "Technical Skills", "Office Suite", "MS Project", "Excel, Visio",
    "Work Experience", "Example Lab | Engineer Intern", "June 2025 to August 2025",
    description, "I tested the endpoints.", tools,
  ].join("\n"));
  assert.deepEqual(sections.map(section => section.kind), ["skills", "experience"]);
  assert.match(sections[0].items[0].wording, /MS Project/u);
  const [role] = sectionGroups(sections[1].items);
  assert.equal(role.heading?.wording, "Example Lab | Engineer Intern\nJune 2025 to August 2025");
  assert.deepEqual(role.items[0], { wording: description, detail: "roleContext" });
  assert.equal(role.items[1].wording, "I tested the endpoints.");
  assert.deepEqual(role.items[2], { wording: tools, detail: "technologies" });
});

test("keeps a named competition, its wrapped challenge title and its recognition together", () => {
  const heading = "International Student Space Challenge 2024";
  const contribution = "Defined the team's simulation rules for the challenge";
  const title = "Beyond Daylight: A Fictional World.";
  const recognition = "Received the official participation certificate from the Student Space Challenge.";
  const references = "Example Team | Official challenge.";
  const text = [
    "Competitions and Activities", heading, "Student Team – Simulation Design", "July 2024 – October 2024",
    "Official hackathon:", "October 5–6, 2024", "Joined the team and discussed the simulation.",
    "• " + contribution, "", title, "• Researched the scenario.", "• Created the visual layout.",
    "• " + recognition, references, "Certifications", "Example Workshop",
  ].join("\n");
  const entry = reviewExperience("pdf", text);
  assert.equal(entry.original, text);
  const [group] = sectionGroups(entry.sections[0].items);
  assert.equal(group.heading?.entry, "activity");
  assert.ok(group.heading?.wording.startsWith(heading + "\n"));
  assert.deepEqual(group.items, [
    { wording: contribution + " " + title + "\nResearched the scenario.\nCreated the visual layout.", attribution: "unclear" },
    { wording: recognition, detail: "recognition" },
    { wording: references, detail: "activityReferences" },
  ]);
  assert.equal(entry.sections[1].kind, "certifications");
});

test("reopens an older edited activity without resetting the student's wording or attribution", () => {
  const entry = {
    method: "pdf" as const, original: "Old source", groupingVersion: 4 as const,
    sections: [{ kind: "activities" as const, title: "Competitions and Activities", items: [
      { wording: "Campus Robot Challenge 2025\nJune 2025 – July 2025" },
      { wording: "I documented six tests for the challenge", attribution: "own" as const },
      { wording: "Signal Track: A Test Challenge." },
      { wording: "My teammate calibrated the motor.", attribution: "others" as const },
      { wording: "Received a certificate of participation.", attribution: "unclear" as const },
    ] }],
  };
  const [group] = sectionGroups(restoreExperience(entry).sections[0].items);
  assert.equal(group.heading?.entry, "activity");
  assert.deepEqual(group.items, [
    { wording: "I documented six tests for the challenge Signal Track: A Test Challenge.", attribution: "own" },
    { wording: "My teammate calibrated the motor.", attribution: "others" },
    { wording: "Received a certificate of participation.", detail: "recognition" },
  ]);
});

test("files corpus heading variants without burying subsequent sections under a profile", () => {
  const { sections } = reviewExperience("pdf", [
    "CONTACTEZ-MOI", "sample@example.com", "PROFESSIONAL PROFILE", "I study embedded systems.",
    "AREAS OF EXPERTISE", "Python, Docker", "ACADEMIC CREDENTIALS", "Licence en informatique",
  ].join("\n"));
  assert.deepEqual(sections.map(section => section.kind), ["contact", "summary", "skills", "education"]);
  assert.equal(sections[2].items[0].wording, "Python, Docker");
});

test("uses dated roles beneath an ambiguous profile heading and keeps a wrapped certification together", () => {
  const { sections } = reviewExperience("pdf", [
    "Certifications", "Example Institute Certified Project", "Manager qualification.",
    "PROFESSIONAL PROFILE", "", "Example Lab", "Senior Business Analyst", "MAY 2024–Present",
    "• I coordinated lab testing.",
  ].join("\n"));
  assert.deepEqual(sections.map(s => s.kind), ["certifications", "experience"]);
  assert.equal(sections[0].items[0].wording, "Example Institute Certified Project\nManager qualification.");
  const [group] = sectionGroups(sections[1].items);
  assert.equal(group.heading?.wording.split("\n")[0], "Example Lab");
  assert.equal(group.items[0].wording, "I coordinated lab testing.");
});

test("separates wrapped prose and a dated job from earlier CV sections", () => {
  const { sections } = reviewExperience("pdf", [
    "EXPERIENCE SUM MARY", "Example Studio | Developer Intern", "June 2025 – August 2025",
    "• I supported lab", "activities.", "•", "I documented my work with several", "technologies.",
    "EDUCATIONAL DETAILS", "Bachelor of Engineering", "2020 – 2024",
    "Example Lab | Platform Engineer", "September 2025 – Present", "Responsible for testing the new dashboard.",
    "PROFESSIONAL TRAININGS & CERTIFICATIONS", "Completed a safety course.",
  ].join("\n"));
  assert.deepEqual(sections.map(section => section.kind), ["experience", "education", "experience", "certifications"]);
  assert.deepEqual(sectionGroups(sections[0].items)[0].items, [{
    wording: "I supported lab activities.\nI documented my work with several technologies.", attribution: "unclear",
  }]);
  const [role] = sectionGroups(sections[2].items);
  assert.match(role.heading?.wording ?? "", /Platform Engineer/u);
  assert.equal(role.items[0].wording, "Responsible for testing the new dashboard.");
});

test("keeps job prose with contributions and preserves a bulleted title when dates support it", () => {
  const { sections } = reviewExperience("pdf", [
    "Professional Experience", "Example Lab", "Engineer Intern", "March 2025 – May 2025",
    "Involved in preparing migration notes with the release manager",
    "for two pilot customers.",
    "• Defined the release review process with three developer teams",
    "and documented its results.",
    "• Software Developer Intern", "June 2025 – August 2025", "I tested six endpoints.",
  ].join("\n"));
  const roles = sectionGroups(sections[0].items);
  assert.equal(roles.length, 2);
  assert.equal(roles[0].heading?.wording, "Example Lab\nEngineer Intern\nMarch 2025 – May 2025");
  assert.deepEqual(roles[0].items, [{
    wording: "Involved in preparing migration notes with the release manager for two pilot customers.\nDefined the release review process with three developer teams and documented its results.",
    attribution: "unclear",
  }]);
  assert.match(roles[1].heading?.wording ?? "", /Software Developer Intern/u);
  assert.equal(roles[1].items[0].wording, "I tested six endpoints.");
});

test("removes repeated standalone PDF counters and contact lines without dropping dates or reference text", () => {
  const text = [
    "Contact", "sample@example.com | 555-010-0199", "Education", "Licence en informatique", "17/20",
    "Page 1 of 2", "", "sample@example.com", "555-010-0199", "Professional Experience",
    "01/2024", "I tested the circuit.", "References", "other@example.com", "Page 2 of 2",
  ].join("\n");
  const entry = reviewExperience("pdf", text);
  assert.equal(entry.original, text);
  const wording = entry.sections.flatMap(section => section.items.map(item => item.wording)).join("\n");
  assert.equal(wording.match(/sample@example\.com/gu)?.length, 1);
  assert.equal(wording.match(/555-010-0199/gu)?.length, 1);
  assert.doesNotMatch(wording, /Page [12] of 2/u);
  assert.match(wording, /17\/20/u);
  assert.match(wording, /01\/2024/u);
  assert.match(wording, /other@example\.com/u);
});

test("keeps multi-page CV headers, job technologies, dated projects, and footers in context", () => {
  const headline = "Computer Science Undergraduate | Full-Stack Developer";
  const text = [
    "Camille Exemple", headline, "camille@example.com", "Portfolio • GitHub • LinkedIn", "",
    "Profile", "I study computer science.", "", "Education",
    "Licence in Computer Science", "Example University", "2021 – 2026",
    "Baccalaureate in Mathematical Sciences", "Example High School", "2019 – 2021",
    "", "Professional Experience",
    "Example Studio", "Developer Intern", "June 2026 – Present", "Remote",
    "• Tested the first", "", "version of a sensor dashboard.",
    "Technologies: React, Laravel, MySQL.",
    "Example Lab Inc.", "January 2026 –", "May 2026", "Remote", "Developer Intern (MERN)",
    "• I documented the second prototype and tested multiple", "Docker instances behind a local load balancer.",
    "Camille Exemple – Curriculum Vitae", "", "Page 1 of 2", "",
    "Technologies: Docker, Nginx.",
    "Selected Projects", "SignalBoard", "A collaborative dashboard", "Summer 2025 – Present", "Personal project",
    "• Built an interface and", "API, storage, and alerts.", "Technologies: TypeScript, SQLite.",
    "", "Online Portfolio", "Developer portfolio", "2025 – Present", "Personal project",
    "• I documented my work.", "Technologies: React, Vite.",
    "Competitions and Activities", "Joined a campus competition.",
    "Certifications and Professional Training", "Completed a safety course.",
    "Languages and Interests", "Languages: French, English", "Interests: Running",
    "Camille Exemple – Curriculum Vitae", "", "Page 2 of 2",
  ].join("\n");
  const { sections, original: retained } = reviewExperience("pdf", text);
  assert.equal(retained, text);
  assert.deepEqual(sections.map(s => s.kind), [
    "contact", "summary", "education", "experience", "projects", "activities", "certifications", "languages", "interests",
  ]);
  assert.match(sections[0].items[0].wording, /Portfolio • GitHub • LinkedIn/u);
  assert.equal(sections[1].items[0].wording, headline + "\nI study computer science.");
  assert.equal(sectionGroups(sections[2].items).length, 2);
  const roles = sectionGroups(sections[3].items);
  assert.deepEqual(roles.map(group => group.heading?.wording.split("\n")[0]), ["Example Studio", "Example Lab Inc."]);
  assert.match(roles[1].heading!.wording, /January 2026 – May 2026\nRemote\nDeveloper Intern \(MERN\)/u);
  assert.deepEqual(roles[0].items.map(item => item.wording), [
    "Tested the first version of a sensor dashboard.", "Technologies: React, Laravel, MySQL.",
  ]);
  assert.match(roles[1].items.at(-1)!.wording, /Technologies: Docker, Nginx\./u);
  assert.equal(roles[1].items.at(-1)!.detail, "technologies");
  assert.equal(roles[1].items[0].wording, "I documented the second prototype and tested multiple Docker instances behind a local load balancer.");
  const projects = sectionGroups(sections[4].items);
  assert.deepEqual(projects.map(group => group.heading?.wording.split("\n")[0]), ["SignalBoard", "Online Portfolio"]);
  assert.equal(projects[0].items[0].wording, "Built an interface and API, storage, and alerts.");
  assert.ok(sections.every(section => section.items.every(item => !/Curriculum Vitae|Page \d of 2/u.test(item.wording))));
});

test("keeps one imported CV and preserves manually added activities during replacement", () => {
  const activity = reviewExperience("manual", "I built a campus demo.");
  const previous = reviewExperience("pdf", "Contact\nCamille Exemple\nExperience\nI tested two sensors.");
  const nextActivity = reviewExperience("manual", "I documented three circuits.");
  const entries = [activity, previous, nextActivity];
  const newText = "Contact\nCamille Exemple\nExperience\nI tested six sensors.";
  const expected = [activity, reviewExperience("pdf", newText), nextActivity];
  const replaced = updateExperienceSources(entries, "pdf", newText);
  assert.deepEqual(replaced, expected);
  assert.strictEqual(replaced?.[0], activity);
  assert.strictEqual(replaced?.[2], nextActivity);
  assert.deepEqual(updateExperienceSources(expected, "paste", newText), [activity, reviewExperience("paste", newText), nextActivity]);
  assert.strictEqual(updateExperienceSources(entries, "manual", activity.original), entries);
});

test("choosing a saved CV preserves its edits and an unreadable replacement leaves sources intact", () => {
  const first = reviewExperience("pdf", "I tested two sensors.");
  const selected = reviewExperience("paste", "I tested six sensors.");
  selected.sections[0].items[0] = { wording: "I tested seven sensors.", attribution: "own" };
  const activity = reviewExperience("manual", "I documented the failures.");
  const legacy = [first, activity, selected];
  const chosen = updateExperienceSources(legacy, selected.method, selected.original);
  assert.deepEqual(chosen, [selected, activity]);
  assert.strictEqual(chosen?.[0], selected);
  assert.strictEqual(updateExperienceSources(chosen!, selected.method, selected.original), chosen);
  assert.equal(updateExperienceSources(legacy, "pdf", "..."), undefined);
  assert.deepEqual(legacy, [first, activity, selected]);
});

test("an explicit reimport applies new grouping to an older CV while reopening preserves edits", () => {
  const original = "Professional Experience\nExample Lab | Developer Intern\n• Built a prototype.\nTechnologies: React.";
  const old = { ...reviewExperience("pdf", original), groupingVersion: 3 as const };
  old.sections[0].items[1].wording = "Built three prototypes.";
  assert.deepEqual(restoreExperience(old).sections, old.sections);
  const entries = [old];
  assert.strictEqual(updateExperienceSources(entries, "pdf", original), entries);
  const updated = updateExperienceSources(entries, "pdf", original, { regroupOldImport: true });
  assert.deepEqual(updated, [reviewExperience("pdf", original)]);
  assert.ok(updated);
  assert.strictEqual(updateExperienceSources(updated, "pdf", original, { regroupOldImport: true }), updated);
});

test("keeps labeled names and standalone phone lines in the CV contact header", () => {
  const review = reviewExperience("pdf", [
    "Nom complet : Élia Mercier", "Étudiante en génie électrique", "• +33 6 00 00 00 00", "Téléphone : 0600000000",
    "Profil professionnel", "Je recherche un stage de quatre mois.", "Formation", "2024 – 2026",
  ].join("\n"));
  assert.deepEqual(review.sections, [
    { kind: "contact", title: "Contact", items: [{ wording: "Nom complet : Élia Mercier\n• +33 6 00 00 00 00\nTéléphone : 0600000000" }] },
    { kind: "summary", title: "Profile", items: [{ wording: "Étudiante en génie électrique" }] },
    { kind: "summary", title: "Profil professionnel", items: [{ wording: "Je recherche un stage de quatre mois." }] },
    { kind: "education", title: "Formation", items: [{ wording: "2024 – 2026" }] },
  ]);
});

test("reads split printed headings and keeps names with an explicit contact block", () => {
  const { sections } = reviewExperience("pdf", [
    "ÉLIA", "MERCIER", "I N F O R M A T I O N S", "P E R S O N N E L L E S", "elia@example.com",
    "Objectif", "Rejoindre une équipe qui développe des capteurs.",
    "PROFESSIONAL", "EXPERIENCE", "Example Lab | Developer Intern", "June 2026 to September 2026",
    "• I tested the sensor.",
  ].join("\n"));
  assert.deepEqual(sections.map(({ kind, title }) => [kind, title]), [
    ["contact", "I N F O R M A T I O N S P E R S O N N E L L E S"], ["summary", "Objectif"],
    ["experience", "PROFESSIONAL EXPERIENCE"],
  ]);
  assert.equal(sections[0].items[0].wording, "ÉLIA\nMERCIER\nelia@example.com");
});

test("files an interleaved contact row without pulling profile or reference wording into Contact", () => {
  const { sections } = reviewExperience("pdf", [
    "Élia Mercier", "Profil professionnel", "Je recherche un stage en électronique.", "✉ elia@example.com",
    "Je conçois des instruments de mesure.", "References", "Contact my supervisor at supervisor@example.com.",
  ].join("\n"));
  assert.deepEqual(sections, [
    { kind: "contact", title: "Contact", items: [{ wording: "Élia Mercier\n✉ elia@example.com" }] },
    { kind: "summary", title: "Profil professionnel", items: [{ wording: "Je recherche un stage en électronique.\nJe conçois des instruments de mesure." }] },
    { kind: "references", title: "References", items: [{ wording: "Contact my supervisor at supervisor@example.com." }] },
  ]);

  const education = reviewExperience("pdf", [
    "Élia Mercier", "FORMATION/CURSUS", "Master en électronique", "✉ elia@example.com", "2024 – 2026",
  ].join("\n"));
  assert.deepEqual(education.sections, [
    { kind: "contact", title: "Contact", items: [{ wording: "Élia Mercier\n✉ elia@example.com" }] },
    { kind: "education", title: "FORMATION/CURSUS", items: [{ wording: "Master en électronique\n2024 – 2026", entry: "study" }] },
  ]);
});

test("keeps unbulleted work descriptions below the correct dated role", () => {
  const role = "Example Lab | Software Engineer";
  const period = "June 2025 to August 2025";
  const text = ["Career Progression", role, period, "Worked with the QA manager to test six endpoints.",
    "Responsible for documenting delays in the", "application logs.",
    "Example Studio | Developer Intern", "June 2024 to July 2024", "• My teammate assembled the sensor.",
    "I calibrated the sensor.",
  ].join("\n");
  const { sections } = reviewExperience("pdf", text);
  assert.equal(sections[0].title, "Career Progression");
  const [first, second] = sectionGroups(sections[0].items);
  assert.equal(first.heading?.wording, role + "\n" + period);
  assert.deepEqual(first.items, [{ wording: "Worked with the QA manager to test six endpoints.\nResponsible for documenting delays in the application logs.", attribution: "unclear" }]);
  assert.deepEqual(second.items.map(item => item.wording), ["My teammate assembled the sensor.", "I calibrated the sensor."]);
});

test("recognizes alternate printed summary and education headings", () => {
  const { sections } = reviewExperience("pdf", [
    "CAREER SUMMARY", "Analyste junior en données.", "SUMMARY OF EXPERIENCE:", "Two years of laboratory experience.",
    "FORMATION/CURSUS", "Master en statistique",
  ].join("\n"));
  assert.deepEqual(sections.map(({ kind, title }) => [kind, title]), [
    ["summary", "CAREER SUMMARY"], ["summary", "SUMMARY OF EXPERIENCE"], ["education", "FORMATION/CURSUS"],
  ]);
});

test("sorts a CV header into Contact and Profile before reading named roles", () => {
  const headline = "WordPress Developer | Software Engineering Master's Student";
  const role = "Example Labs | Full-Stack Developer Intern";
  const dates = "June 2026 to September 2026";
  const text = ["Élia Mercier", headline, "", "GitHub | LinkedIn", "Experience", role, dates,
    "• Built a public listings app.", "Technical Skills", "GitHub | LinkedIn"].join("\n");
  for (const method of ["pdf", "paste"] as const) {
    const entry = reviewExperience(method, text);
    assert.equal(entry.original, text);
    assert.deepEqual(entry.sections, [
      { kind: "contact", title: "Contact", items: [{ wording: "Élia Mercier\nGitHub | LinkedIn" }] },
      { kind: "summary", title: "Profile", items: [{ wording: headline }] },
      { kind: "experience", title: "Experience", items: [
        { wording: role + "\n" + dates, entry: "role" },
        { wording: "Built a public listings app.", attribution: "unclear" },
      ] },
      { kind: "skills", title: "Technical Skills", items: [{ wording: "GitHub | LinkedIn" }] },
    ]);
  }
  const withoutHeading = reviewExperience("pdf", ["Élia Mercier", "GitHub | LinkedIn", role, dates].join("\n"));
  assert.deepEqual(withoutHeading.sections.map(({ kind }) => kind), ["contact", "experience"]);
});

test("combines nearby bullets within a role without crossing actor or role boundaries", () => {
  const text = [
    "Experience", "Example Labs | Developer Intern", "June 2026 to September 2026",
    "• Built an app with React and MySQL.", "• Refined features through feedback.",
    "• My teammate designed the API.", "• I tested six endpoints.", "• I documented the failures.",
    "Example Workshop | Developer Intern", "June 2025 to July 2025",
    "• I tested the sensors.",
  ].join("\n");
  const { sections } = reviewExperience("pdf", text);
  assert.deepEqual(sectionGroups(sections[0].items).map(group => group.items), [
    [
      { wording: "Built an app with React and MySQL.\nRefined features through feedback.", attribution: "unclear" },
      { wording: "My teammate designed the API.", attribution: "unclear" },
      { wording: "I tested six endpoints.\nI documented the failures.", attribution: "unclear" },
    ],
    [{ wording: "I tested the sensors.", attribution: "unclear" }],
  ]);
});

test("regroups an untouched saved CV and keeps older student edits and newer manual splits", () => {
  const heading = "Example Labs | Developer Intern\nJune 2026 to September 2026";
  const first = "Built a listings app.";
  const second = "Refined features through feedback.";
  const original = ["Experience", heading, "• " + first, "• " + second].join("\n");
  const oldSections = [{ kind: "experience" as const, title: "Experience", items: [
    { wording: heading, entry: "role" as const },
    { wording: first, attribution: "unclear" as const },
    { wording: second, attribution: "unclear" as const },
  ] }];
  const unchanged = { method: "pdf" as const, original, sections: oldSections };
  const restored = restoreExperience(unchanged);
  assert.equal(restored.sections[0].items[1].wording, first + "\n" + second);
  const editedSections = [{ ...oldSections[0], items: [oldSections[0].items[0],
    { wording: "Built a listings app for students.", attribution: "own" as const }, oldSections[0].items[2]] }];
  assert.deepEqual(restoreExperience({ ...unchanged, sections: editedSections }).sections, editedSections);
  assert.deepEqual(restoreExperience({ ...restored, sections: oldSections }).sections, oldSections);
});

test("keeps each role and its dates above that role’s contributions in one subsection", () => {
  const text = [
    "Professional experience",
    "Example Labs | Full-Stack Developer Intern", "June 2026 to September 2026",
    "Built a public listings app with React, Laravel, and MySQL.",
    "My teammate assembled the sensor board. I documented six measurements.",
    "Camp Atelier", "Stagiaire en électronique", "juin 2025 – août 2025",
    "• J’ai calibré le capteur à trois angles.",
  ].join("\n");
  const { sections } = reviewExperience("pdf", text);
  assert.equal(sections.length, 1);
  assert.deepEqual(sectionGroups(sections[0].items).map(group => ({
    heading: group.heading?.wording, contributions: group.items.map(item => item.wording),
  })), [
    { heading: "Example Labs | Full-Stack Developer Intern\nJune 2026 to September 2026", contributions: [
      "Built a public listings app with React, Laravel, and MySQL.",
      "My teammate assembled the sensor board.", "I documented six measurements.",
    ] },
    { heading: "Camp Atelier\nStagiaire en électronique\njuin 2025 – août 2025", contributions: ["J’ai calibré le capteur à trois angles."] },
  ]);
});

test("all experience sources preserve original words and confirm corrected attribution", () => {
  for (const method of experienceMethods) {
    const entry = reviewExperience(method, original);
    assert.equal(entry.sections.length, 1);
    const [section] = entry.sections;
    assert.equal(section.title, "Experience");
    assert.deepEqual(section.items, [
      { wording: "My teammate built the API.", attribution: "unclear" },
      { wording: "I tested the endpoints and documented the failures.", attribution: "unclear" },
    ]);

    const confirmed = confirmExperience([{
      ...entry,
      sections: [{ ...section, items: [
        { ...section.items[0], attribution: "others" },
        { wording: "I tested six endpoints and documented the failures.", attribution: "own" },
        { wording: " … ", attribution: "unclear" },
      ] }],
    }]);
    assert.deepEqual(confirmed, [{
      ...entry,
      sections: [{ ...section, items: [
        { wording: "My teammate built the API.", attribution: "others" },
        { wording: "I tested six endpoints and documented the failures.", attribution: "own" },
      ] }],
    }]);
  }
});

test("keeps accented and right-to-left wording without assigning an author", () => {
  const original = "Projet d’équipe\r\nJ’ai testé six requêtes.\r\nكتبتُ التقرير.";
  const entry = reviewExperience("paste", original);
  assert.equal(entry.original, original);
  assert.deepEqual(entry.sections, [{
    kind: "projects", title: "Projet d’équipe", items: [
      { wording: "J’ai testé six requêtes.", attribution: "unclear" },
      { wording: "كتبتُ التقرير." },
    ],
  }]);
});

test("organizes a long CV by its bilingual headings and discards standalone marks", () => {
  const skills = ["C++", "C#", ".NET", ...Array.from({ length: 100 }, (_, index) => `Instrument ${index + 1}`)];
  const original = [
    "Informations", "personnelles", "Camille Exemple", ".", "•••", "—",
    "Compétences techniques", ...skills, "Technical Skills & Interests", "Building radios",
    "Loisirs : Club d’échecs : capitaine", "···", "Formation", "Baccalauréat général",
    "Expérience professionnelle", "• Mon coéquipier a conçu le circuit.",
    "• J’ai vérifié le câblage et documenté les", "résultats de six mesures.",
  ].join("\n");
  const entry = reviewExperience("pdf", original);
  assert.equal(entry.original, original);
  assert.deepEqual(entry.sections, [
    { kind: "contact", title: "Informations personnelles", items: [{ wording: "Camille Exemple" }] },
    { kind: "skills", title: "Compétences techniques", items: [{ wording: skills.join("\n") }] },
    { kind: "skills", title: "Technical Skills & Interests", items: [{ wording: "Building radios" }] },
    { kind: "interests", title: "Loisirs", items: [{ wording: "Club d’échecs : capitaine" }] },
    { kind: "education", title: "Formation", items: [{ wording: "Baccalauréat général" }] },
    { kind: "experience", title: "Expérience professionnelle", items: [
      { wording: "Mon coéquipier a conçu le circuit.", attribution: "unclear" },
      { wording: "J’ai vérifié le câblage et documenté les résultats de six mesures.", attribution: "unclear" },
    ] },
  ]);
  assert.deepEqual(reviewExperience("paste", "...\n•\n—").sections, []);
});

test("proposes headings for clear text and lets the student refile ambiguous wording", () => {
  const original = "Maker club member\nPython, Docker, C++\nBachelor of Computer Science";
  const entry = reviewExperience("paste", original);
  assert.deepEqual(entry.sections.map(({ title }) => title), ["Unsorted", "Technical Skills", "Education"]);
  const sections = moveSectionItem(entry.sections, 0, 0, { kind: "activities", title: "Activities" });
  assert.deepEqual(sections.map(({ title }) => title), ["Technical Skills", "Education", "Activities"]);
  assert.deepEqual(sections.at(-1)?.items, [{ wording: "Maker club member", attribution: "unclear" }]);
});

test("keeps skill subheadings in their parent section and recognizes letter-spaced headings", () => {
  const entry = reviewExperience("pdf", "Technical Skills\nProgramming Languages: Python, C++\nTools: Docker\nL A N G U E S\nFrançais, anglais");
  assert.deepEqual(entry.sections, [
    { kind: "skills", title: "Technical Skills", items: [
      { wording: "Programming Languages: Python, C++", entry: "skill" },
      { wording: "Tools: Docker", entry: "skill" },
    ] },
    { kind: "languages", title: "L A N G U E S", items: [{ wording: "Français, anglais" }] },
  ]);
});

test("recognizes project and education entries without reopening a parent section", () => {
  const entry = reviewExperience("paste", [
    "## Projects", "### Weather Station", "Built the temperature logger.",
    "Sensor dashboard project", "J’ai testé le capteur.",
    "## Formation", "2022 – 2025", "Licence en physique", "Institut Exemple",
    "Baccalauréat scientifique", "2022", "Lycée Exemple",
  ].join("\n"));
  assert.deepEqual(entry.sections.map(section => section.title), ["Projects", "Formation"]);
  assert.deepEqual(sectionGroups(entry.sections[0].items).map(group => group.heading?.wording), ["### Weather Station", "Sensor dashboard project"]);
  assert.deepEqual(sectionGroups(entry.sections[1].items).map(group => group.heading?.wording), [
    "2022 – 2025\nLicence en physique\nInstitut Exemple", "Baccalauréat scientifique\n2022\nLycée Exemple",
  ]);
});

test("groups an existing edited role without losing work attribution or merging roles with blank details", () => {
  const original = "Professional Experience\nExample Lab | Engineer Intern\nI tested the circuits.";
  const oldDraft = { method: "pdf" as const, original, sections: [{ kind: "experience" as const, title: "Professional Experience", items: [
    { wording: "Example Lab | Engineer Intern\nJune 2025 to August 2025" },
    { wording: "I tested six circuits.", attribution: "own" as const },
    { wording: "Example Workshop | Developer Intern\nJune 2024 to August 2024" },
    { wording: "My teammate built the logger.", attribution: "others" as const },
  ] }] };
  const draft = restoreExperience(oldDraft);
  assert.deepEqual(sectionGroups(draft.sections[0].items).map(group => group.items[0].attribution), ["own", "others"]);
  draft.sections[0].items[2] = { ...draft.sections[0].items[2], wording: "" };
  const [confirmed] = confirmExperience([draft]);
  const groups = sectionGroups(restoreExperience(confirmed).sections[0].items);
  assert.deepEqual(groups.map(group => group.items[0].wording), ["I tested six circuits.", "My teammate built the logger."]);
  assert.equal(groups[1].heading?.wording, "");
});

test("recognizes French roles that print the period before the job title", () => {
  const entry = reviewExperience("pdf", [
    "Expériences professionnelles", "Du 1er juin 2025 au 31 août 2025", "Contrôleuse de gestion", "Atelier Exemple",
    "• Vérifié les lignes du budget.", "Septembre 2024 – Décembre 2024", "Médiation culturelle", "Maison Exemple",
    "• Préparé un guide de visite.",
  ].join("\n"));
  assert.deepEqual(sectionGroups(entry.sections[0].items).map(group => group.heading?.wording), [
    "Du 1er juin 2025 au 31 août 2025\nContrôleuse de gestion\nAtelier Exemple",
    "Septembre 2024 – Décembre 2024\nMédiation culturelle\nMaison Exemple",
  ]);
});

test("reopens legacy reviews with original headings, corrected wording and saved attribution", () => {
  const legacy = {
    method: "paste" as const,
    original: "Projects\n" + original + "\nI filed a second report.",
    passages: [
      { wording: "Projects", attribution: "unclear" as const },
      { wording: "My teammate built the API.", attribution: "others" as const },
      { wording: "I tested six endpoints and documented the failures.", attribution: "own" as const },
      { wording: "", attribution: "unclear" as const },
    ],
  };
  assert.deepEqual(restoreExperience(legacy).sections, [{ kind: "projects", title: "Projects", items: legacy.passages.slice(1, 3) }]);
  const unedited = {
    method: "pdf" as const,
    original: "Expérience professionnelle\nI documented the\nresults.",
    passages: ["Expérience professionnelle", "I documented the", "results."].map(wording => ({ wording, attribution: "unclear" as const })),
  };
  assert.deepEqual(restoreExperience(unedited).sections, [{
    kind: "experience", title: "Expérience professionnelle",
    items: [{ wording: "I documented the results.", attribution: "unclear" }],
  }]);
});
