# Travel Demand Modeling Handbook

**Travel Demand Modeling: From Discrete Choice Theory to Activity-Based Microsimulation** is a standalone graduate-level textbook. Its [table of contents](index.html#contents) has three parts and nine chapters. Chapters 01–07 are complete. Chapters 08–09 are linked placeholders.

## Open the handbook

Open `index.html` directly in a current browser. All chapter content, styles, controls and diagrams run from local files. The handbook needs no package installation, build, server, account or API key. Enable JavaScript for the interactive exercises, theme switch and reading progress. The prose, chapter links, and native MathML equations also work with JavaScript off.

Theme and the most recently reached section of each published chapter use browser-local storage where available. The table of contents can resume each chapter at its saved section. Browsers can restrict storage for local files, private sessions and similar contexts. The completed chapters and their demonstrations need only the handbook directory. External reference links require an internet connection.

## Contents and maintenance

- `index.html` is the cover and chapter directory.
- `chapters/chapter01.html` contains Chapter 01, its section anchors, interactive controls, review questions, and citations.
- `chapters/chapter02.html` teaches random utility, MNL, Nested Logit, and Multinomial Probit with 15 interactive examples, 18 review questions and worked comparisons.
- `chapters/chapter03.html` covers estimation, independent validation, elasticities, transit waiting, and benefit appraisal with 18 interactive examples, 23 review questions, and optional derivations.
- `chapters/chapter04.html` covers activity generation, destination choice, TASHA scheduling, and the transition from schedules to trips and tours in 18 lessons, with 13 interactive examples and 23 review questions.
- `chapters/chapter05.html` covers constrained trip-mode sequences, persistent random utility, household vehicle allocation, and simulated estimation in 24 lessons, with 12 interactive examples, 28 review questions, and 5 technical interview questions.
- `chapters/chapter06.html` covers population synthesis, road and transit assignment, reliability, regional feedback, and the documented GTAModel and GGHM architectures in 30 lessons, with 20 interactive examples, 35 review questions, and 5 technical interview questions.
- `chapters/chapter07.html` follows the frozen simulator from activity requests to independent reserved evaluation in 17 lessons, with eight offline explorers and seven review questions.
- `chapters/chapter08.html` and `chapters/chapter09.html` are coming-soon pages.
- `assets/css/style.css` defines the shared layout, theme variables, mobile styles and print rules.
- `assets/js/main.js` initializes shared controls and Chapter 01 examples. `assets/js/chapter02.js` supplies Chapter 02’s probability and simulation examples. `assets/js/chapter03.js` supplies the estimation, evaluation, waiting-time, and appraisal examples. `assets/js/chapter04.js` supplies the activity generation, location choice, and scheduling examples. `assets/js/chapter05.js` supplies the mode sequence, vehicle allocation, and simulation examples. `assets/js/chapter06.js` supplies the regional modeling and assignment examples. Calculation functions run independently of the document.
- `assets/js/chapter07-data.js` provides the example data used by the Chapter 07 explorers in `assets/js/chapter07.js`.
- `assets/figures/` contains local SVGs. Charts render from the included example data.

To add a chapter, use the relevant placeholder and retain the shared header, styles and script. Give each reading section a stable ID and list its numbered link below its chapter in the sidebar. Use the opening **In this chapter** box for a short learning preview. The index and chapter rails are plain HTML and work without JavaScript. Update the corresponding links and readiness labels when a chapter is published.

Print a chapter through the browser with the desired examples selected. Expand any review answers, optional derivations, or iteration history you want on the printed pages.

## Editorial guidance

- Introduce concepts and define terminology before relying on them. Keep worked examples self-contained and label hypothetical inputs and results.
- Distinguish theory from published findings. Cite the public literature and use later-chapter links for concepts developed in more detail elsewhere.
- Use Chapter 07 to introduce the simulator and explain its results in a self-contained case study.
