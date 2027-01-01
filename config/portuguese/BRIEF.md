# Writing a unit of the European Portuguese course

The course is for one adult learner: native Dutch, fluent English, **dyslexic**, learning **European Portuguese (Portugal)** from zero, about 30 minutes a day for a year. Everything is heard first (a pt-PT text-to-speech voice reads every Portuguese string), so write Portuguese that sounds natural when spoken. The app shows English explanations, so keep English **short, plain, and concrete** (dyslexia: short sentences, no walls of text, no jargon without an example).

One YAML file per unit: `config/portuguese/units/NN.yml` (two digits, e.g. `06.yml`). UTF-8. Quote every string that contains `:` `#` `?` `!` or starts with a special character — simplest: double-quote all `pt`/`en` strings.

## Schema (exactly these keys)

```yaml
number: 6
title: "At the café"
goal: "Order a coffee and a pastry, and pay."      # a can-do statement, one line
intro: "Two or three short English sentences: what you'll be able to do and why it matters in Portugal."
sound:                                             # one pronunciation point per unit
  title: "The nasal ão"
  explain: "2–4 short English sentences. Describe the sound by comparison to Dutch or English where possible."
  examples:                                        # 4–6 words/short phrases that show the sound
    - { pt: "pão", en: "bread" }
grammar:
  title: "Queria… for polite requests"
  explain: "2–5 short English sentences. One rule, with the pattern shown plainly."
  examples:                                        # 3–5 sentences
    - { pt: "Queria um café.", en: "I'd like a coffee." }
phrases:                                           # exactly 32 (checkpoint units: 16), ordered most useful / most frequent first
  - pt: "Queria uma bica, se faz favor."
    en: "I'd like an espresso, please."
    note: "Bica = espresso in Lisbon; in Porto say 'um cimbalino' or just 'um café'."   # optional, max ~15 words; only when genuinely useful
dialogue:
  title: "Coffee in Lisbon"
  lines:                                           # 6–10 lines, two speakers, uses this unit's phrases
    - { who: "Empregado", pt: "Bom dia! O que deseja?", en: "Good morning! What would you like?" }
    - { who: "Lucas", pt: "Bom dia. Queria uma bica, se faz favor.", en: "Good morning. I'd like an espresso, please." }
listening:                                         # exactly 5 (checkpoint units: 8)
  - pt: "Queria um galão e uma torrada, se faz favor."   # a sentence the learner HEARS (not reads)
    question: "What does the customer order?"      # English
    options: ["A milky coffee and toast", "An espresso and a pastry", "Orange juice and bread"]   # exactly 3, English
    answer: 0                                      # 0-based index of the right option; vary the position across items
speaking:                                          # a role-play the Claude tutor runs and judges
  tutor_role: "a waiter in a busy Lisbon café"
  task: "Order a drink and something to eat, ask how much it is, and pay."   # what the learner must do, English
  checklist:                                       # 3–4 concrete things the learner must say/do
    - "Greets the waiter"
    - "Orders with Queria… or Pode trazer-me…"
    - "Asks the price"
```

The learner is called Lucas in dialogues (the other speaker: a role name in Portuguese like Empregado/Empregada, or a Portuguese first name like Inês, João, Rita, Tiago, Ana, Miguel).

## Content rules

- **European Portuguese only.** Post-1990-reform European spelling (ótimo, atual, ação, facto, receção). Never Brazilian vocabulary or grammar. Specifically:
  - Pronoun after the verb in plain statements: **chamo-me, levanto-me, dá-me, diga-me**. Before the verb after não, question words, que, and já/também/ainda/só/nunca/sempre: **não me lembro, como te chamas?, já te disse**. Never a sentence starting with a pronoun ("Me chamo" is wrong).
  - Progressive = **estar a + infinitive** ("estou a trabalhar"), never the -ndo form.
  - Address: **tu** with friends (verb 2nd person: "tu falas", "como estás?"); with strangers/service use the 3rd-person verb without a pronoun ("Como se chama?", "Deseja mais alguma coisa?") or **o senhor / a senhora**. Avoid "você" except to note it exists (it can sound cold). Plural "vocês".
  - Article before possessives and (informally) first names: "o meu irmão", "a Inês".
  - Vocabulary: pequeno-almoço, autocarro, comboio, elétrico, metro, telemóvel, casa de banho, bica/café, galão, sumo, frigorífico, ecrã, fixe, miúdo/miúda, rapariga, rapaz, camisola, casaco, paragem, talho, renda, propina, se calhar, apetece-me, giro, "Está?" on the phone, "se faz favor"/"por favor", "obrigado/obrigada" (by speaker gender; Lucas is male → "obrigado").
  - Never: ônibus, trem, celular, banheiro, café da manhã, suco, geladeira, tela, legal (=cool), garoto/moça (as default), gerund progressives, "a gente" overuse (it exists colloquially; avoid in core phrases).
- Lucas is a man: adjectives in his own lines are masculine ("Estou cansado", "Sou holandês").
- **Build cumulatively.** Reuse vocabulary from earlier units (see the syllabus) so later units feel familiar; introduce new words mostly in the unit's theme. Don't put look-alike items that are easy to confuse next to each other in the phrase list.
- **Phrases are chunks people actually say** — greetings, questions, answers, short sentences (2–10 words mostly). A few single words are fine when they're key nouns, but prefer them inside a short phrase ("o autocarro" → "Onde é a paragem do autocarro?" plus a shorter "o autocarro" only if needed). Mix statements, questions and answers. No duplicates across the unit (and avoid repeating phrases obviously already taught in earlier units of the syllabus).
- English translations natural, not word-for-word. Keep each `en` under ~12 words.
- Listening sentences use mostly this unit's and earlier units' words; the wrong options are plausible.
- Checkpoint units (24, 45): `phrases` are 16 useful consolidation/"glue" phrases not taught before (e.g. "Pode repetir, se faz favor?", "Mais devagar, por favor."), listening has 8 items spanning the earlier units, the speaking task is a longer mixed conversation.
- Be accurate. If unsure whether a form is European or Brazilian, choose a safer alternative.

## Syllabus (unit · theme · key grammar/sound · vocab)

1 Hello & politeness · stress, vowel reduction intro · olá, bom dia, boa tarde/noite, obrigado, se faz favor, desculpe, com licença, adeus, até logo
2 My name is… · enclisis as a chunk; tu vs 3rd person / o senhor · chamo-me, como te chamas? / como se chama?, muito prazer
3 Numbers 0–20, phone · nasal vowels (um, bem, não, mãe) · número de telemóvel, zero…vinte
4 Who I am · ser; gender; o/a/um/uma · sou holandês, professions, countries
5 How are you? · estar; ser vs estar first contrast · como estás?, tudo bem?, cansado, contente, aqui/ali
6 At the café · "Queria…" polite chunk; numbers 20–100; € · bica, galão, torrada, pastel de nata, a conta se faz favor
7 Where I live · present tense -ar verbs; questions · moro em, falo, trabalho, onde moras?
8 Family · ter; possessive + article; plurals · o meu pai, a minha irmã, filhos, miúdos
9 Time & days · São… horas, à uma · a que horas?, segunda-feira…, de manhã
10 Meals · present tense -er/-ir · pequeno-almoço, almoço, jantar, sumo, pão
11 Daily routine · reflexives + enclisis; proclisis after não · levanto-me, deito-me, não me levanto cedo
12 Right now · estar a + infinitive vs habitual present · estou a trabalhar / a ler
13 My home · há vs estar; contractions no/na/do/da · casa de banho, quarto, cozinha, frigorífico
14 Around town · ir a/para (ao, à); imperative chunks · vire à esquerda, siga em frente, paragem
15 Transport · ir/vir irregular · autocarro, comboio, metro, elétrico, bilhete, ida e volta
16 Shopping & clothes · este/esse/aquele, isto/isso; agreement · camisola, casaco, quanto custa?, colours
17 Likes & hobbies · gostar de + contraction; preferir · gosto do/da, adoro, fixe
18 Weather & months · estar/fazer/haver; está a chover · está calor, faz sol, seasons
19 Body & health · doer + clitic (dói-me) · cabeça, farmácia, centro de saúde
20 Plans · ir + infinitive · amanhã, logo, para a semana, fim de semana
21 Can / want / know · irregular presents (fazer, poder, querer, saber, dizer, pôr, ver, dar) · posso…?, sei, não sei
22 Phone & messages · direct object pronouns o/a/-lo/-la · Está?, liga-me, vejo-o, mensagem
23 Describing people · comparatives (mais…do que, melhor, tão…como) · alto, simpático, giro
24 A1 checkpoint · review · —
25 Yesterday I… · pretérito perfeito -ar · ontem, falei, trabalhei
26 Last weekend · perfeito -er/-ir; ir/ser = fui · comi, saí, fui a
27 What happened · irregular perfeito (estive, tive, fiz, pude, vim, disse) · —
28 Restaurant · formal imperative (traga-me); complaints · prato do dia, bacalhau, couvert, imperial/fino
29 When I was little · imperfeito for habits · quando era miúdo, costumava
30 Telling stories · perfeito vs imperfeito; estava a… quando · de repente, entretanto
31 Giving & sending · lhe/lhes, me/te · dá-me, mando-lhe
32 Work & study · há + time (trabalho aqui há 2 anos) · empresa, escritório, reunião
33 Travel in Portugal · Queria reservar… · Lisboa, Porto, Algarve, Açores, Madeira, quarto duplo
34 Proclisis triggers · já/também/ainda/só/nunca, wh-questions · já te disse, onde te sentaste?
35 Invitations · apetecer; accepting/refusing · queres ir…?, apetece-me, combinado!, se calhar
36 At the doctor · tu/3rd-person imperatives; symptoms · marcar consulta, tenho febre
37 Opinions · acho que / parece-me que; ser/estar meaning shifts · concordo, aborrecido
38 Renting & chores · ter de / ter que · renda, arrendar, limpar, lavar a loiça
39 Polite requests · colloquial imperfeito as conditional (podia); gostaria · podia ajudar-me?, será que…?
40 Lately… · perfeito composto (EP meaning: repeated/ongoing lately) · tenho andado cansado, ultimamente
41 Market & groceries · quantities · um quilo de, meia dúzia, talho, peixaria, mercearia
42 Festivals & customs · costumar + infinitive · Santos Populares, Natal, Carnaval
43 News & reports · reported speech (disse que…) · simple news sentences
44 My trip · integrate past tenses + estar a · narrating an experience
45 A2 checkpoint · review · —
