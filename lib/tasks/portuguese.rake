# bin/rails portuguese:check: checks the lessons in config/portuguese/units (config/portuguese/BRIEF.md).
namespace :portuguese do
  desc "Check the Portuguese lessons: structure, counts, duplicates and Brazilian forms"
  task check: :environment do
    # Words and forms that give Brazilian Portuguese away. Each is a whole-word match on the Portuguese text.
    brazilian = {
      /\b(ônibus|onibus|trem|celular|banheiro|geladeira|suco|açougue|aluguel|pedágio|bonde|cafezinho|xícara)\b/i => "Brazilian word",
      /\bcafé da manhã\b/i => "Brazilian word (pequeno-almoço)",
      /\b(tela)\b/i => "Brazilian word (ecrã)",
      /\b[a-zçãõáéíóú]+(ando|endo|indo)\b/i => "-ndo form (EP uses estar a + infinitive)",
      /\bvocê\b/i => "você (EP avoids it)",
      # "Se faz favor" and "Se calhar" are fixed expressions; "Nos" at the start is usually em + os.
      /(\A|[.!?]\s+|["“]\s*)(Me|Te|Lhe|Se(?! faz favor| calhar))\s+[a-zç]/ => "pronoun before the verb at the start of a sentence",
      /\b(legal)\b/i => "legal (EP: fixe)",
      /\b(fato)\b/i => "fato means 'suit' in EP (facto = fact)"
    }
    # -ndo words that are fine in European Portuguese.
    allowed_ndo = %w[quando mundo segundo fundo lindo vindo bem-vindo mando ando comando demando abundo redondo]

    problems = []
    seen = {}
    units = Portuguese::Course.units
    expected = (1..45).to_a
    problems << "missing units: #{(expected - units.map { |u| u['number'] }).join(', ')}" if units.size != 45

    # YAML keeps the last of a repeated key, so a file written twice looks fine when loaded.
    Dir[Portuguese::Course.path.join("*.yml")].each do |file|
      keys = File.read(file).scan(/^([a-z_]+):/).flatten
      problems << "#{File.basename(file)}: repeated keys #{keys.tally.select { |_, c| c > 1 }.keys.join(', ')}" if keys.uniq.size != keys.size
    end

    units.each do |unit|
      n = unit["number"]
      checkpoint = [ 24, 45 ].include?(n)
      where = "unit #{n}"
      %w[title goal intro sound grammar phrases dialogue listening speaking].each do |key|
        problems << "#{where}: no #{key}" if unit[key].blank?
      end
      want = checkpoint ? 16 : 32
      problems << "#{where}: #{unit['phrases'].size} phrases, expected #{want}" if unit["phrases"].size != want
      want = checkpoint ? 8 : 5
      problems << "#{where}: #{Array(unit['listening']).size} listening items, expected #{want}" if Array(unit["listening"]).size != want
      Array(unit["listening"]).each_with_index do |item, i|
        problems << "#{where} listening #{i + 1}: needs 3 options and an answer 0–2" unless item["options"].is_a?(Array) && item["options"].size == 3 && (0..2).cover?(item["answer"])
      end
      problems << "#{where}: speaking needs tutor_role, task and checklist" unless unit.dig("speaking", "tutor_role") && unit.dig("speaking", "task") && unit.dig("speaking", "checklist").present?

      texts = unit["phrases"].map { |p| [ "phrase", p["pt"] ] } +
              Array(unit.dig("dialogue", "lines")).map { |l| [ "dialogue", l["pt"] ] } +
              Array(unit["listening"]).map { |l| [ "listening", l["pt"] ] } +
              Array(unit.dig("grammar", "examples")).map { |e| [ "grammar", e["pt"] ] }
      texts.each do |kind, text|
        next if text.blank?
        brazilian.each do |pattern, label|
          text.scan(pattern) do
            match = Regexp.last_match[0].strip
            next if label.start_with?("-ndo") && allowed_ndo.include?(match.downcase)
            problems << "#{where} #{kind}: #{label}: #{text}"
          end
        end
      end

      unit["phrases"].each do |phrase|
        problems << "#{where}: phrase without pt/en" if phrase["pt"].blank? || phrase["en"].blank?
        normal = phrase["pt"].to_s.downcase.gsub(/[[:punct:]]/, "").squish
        if seen[normal]
          problems << "#{where}: duplicate of unit #{seen[normal]}: #{phrase['pt']}"
        else
          seen[normal] = n
        end
      end
    end

    puts "#{units.size} units, #{Portuguese::Course.cards.size} phrases."
    if problems.empty?
      puts "No problems."
    else
      puts problems
      puts "#{problems.size} problems."
      exit 1
    end
  end
end
