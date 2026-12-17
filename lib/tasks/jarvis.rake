require "open3"
require "socket"


namespace :jarvis do
  desc "Send speaker/, voice-server/ and windows/ to the Jarvis PC when they changed, waking it if needed"
  task deploy: :environment do
    folders = %w[speaker voice-server windows]
    files = folders.flat_map { |folder| Dir.glob("#{folder}/**/*", base: Rails.root) }
      .reject { |path| path.include?("__pycache__") || File.directory?(Rails.root.join(path)) }.sort
    digest = Digest::SHA256.hexdigest(files.map { |path| "#{path}:#{Digest::SHA256.file(Rails.root.join(path))}" }.join("\n"))

    if !Assistant::Pc.configured?
      puts "ASSISTANT_PC_URL isn't set: no Jarvis PC to deploy to."
      next
    elsif Rails.cache.read("assistant/pc_deployed") == digest
      puts "The Jarvis PC is up to date."
      next
    end

    host = URI(Assistant::Pc::URL).host
    awake = -> { Socket.tcp(host, 22, connect_timeout: 3) { true } rescue false }
    version = Assistant::Pc.version
    was_awake = awake.call

    unless was_awake
      puts "Waking the Jarvis PC..."
      Assistant::Pc.send_wake
      24.times { break if awake.call; sleep 5 }
      abort "The Jarvis PC didn't wake up." unless awake.call
    end

    tar = [ "tar", "-czf", "-", "--exclude=__pycache__", "--exclude=.venv", *folders ]
    ssh = [ "ssh", "-T", "-i", File.expand_path("~/.ssh/jarvis_pc_deploy"), "-o", "BatchMode=yes", "-o", "ConnectTimeout=15",
            "-o", "StrictHostKeyChecking=accept-new", "karaoke@#{host}" ]
    statuses = Open3.pipeline(tar, ssh, chdir: Rails.root.to_s)
    abort "Deploying to the Jarvis PC failed." unless statuses.all?(&:success?)

    Rails.cache.write("assistant/pc_deployed", digest)
    puts "Deployed to the Jarvis PC."

    # Back to sleep if it was asleep, unless you came home or an alarm needs it in the meantime.
    if !was_awake && Assistant::Pc.version == version
      36.times { break if Assistant::Pc.ready?; sleep 5 }
      puts "Back to sleep: #{Assistant::Pc.hibernate}" if Assistant::Pc.version == version
    end
  end
end
