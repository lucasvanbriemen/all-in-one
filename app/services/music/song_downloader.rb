module Music
  class SongDownloader
    AUDIO_DIR = Pathname.new(ENV.fetch("MUSIC_AUDIO_DIR") { Rails.root.join("storage/audio").to_s })
    WORK_ROOT = Rails.root.join("tmp/music-download")
    DOWNLOAD_TIMEOUT_SECONDS = 180
    DOWNLOAD_NAME = "download".freeze
    # yt-dlp prints these, one per line, next to the audio so a song that is
    # not in the database yet can be created without another request.
    METADATA_FIELDS = %w[ %(track,title)s %(artists.0,artist,uploader)s %(album|)s %(thumbnail)s %(duration)s ].freeze
    VIDEO_ID = /\A[A-Za-z0-9_-]{11}\z/
    # New downloads are stored as m4a: YouTube already serves AAC in an m4a
    # container, so it is kept as-is instead of spending seconds re-encoding.
    # Songs downloaded before that are mp3 and keep being served.
    EXTENSION = "m4a".freeze
    CONTENT_TYPES = { ".m4a" => "audio/mp4", ".mp3" => "audio/mpeg" }.freeze

    class << self
      # The stored file for this song, or where a new download goes.
      def path(id)
        existing = CONTENT_TYPES.keys.map { |ext| AUDIO_DIR.join("#{id}#{ext}") }.find(&:file?)
        existing || AUDIO_DIR.join("#{id}.#{EXTENSION}")
      end

      def content_type(path)
        CONTENT_TYPES.fetch(File.extname(path))
      end

      def downloaded?(id)
        path(id).file?
      end

      def ensure_downloaded(id)
        return false unless id.match?(VIDEO_ID)
        return true if downloaded?(id)

        with_lock(id) do
          next true if downloaded?(id)

          metadata = download(id)
          next false unless downloaded?(id)

          create_song(id, metadata)
          true
        end
      end

      private

      def with_lock(id)
        FileUtils.mkdir_p(AUDIO_DIR)
        File.open(AUDIO_DIR.join("#{id}.lock"), File::RDWR | File::CREAT) do |lock|
          lock.flock(File::LOCK_EX)
          yield
        end
      end

      def create_song(id, metadata)
        return if metadata.nil? || Song.exists?(id: id)

        title, artist, album, thumbnail, duration = metadata
        Song.create!(
          id: id,
          title: title,
          artist: artist,
          album: album.presence || title,
          image_url: thumbnail.presence || Song::PLACEHOLDER_IMAGE,
          duration: duration.to_i
        )
      end

      # Returns the metadata lines when the download produced a file.
      def download(id)
        work_dir = WORK_ROOT.join(SecureRandom.hex(8))
        FileUtils.mkdir_p(work_dir)
        produced = work_dir.join("#{DOWNLOAD_NAME}.#{EXTENSION}")
        metadata_file = work_dir.join("metadata.txt")

        options = [
          tool("yt-dlp"),
          # yt-dlp needs a JavaScript engine to solve YouTube's media-URL challenge.
          "--js-runtimes", "node",
          "--no-playlist",
          # m4a when YouTube has it (almost always), so no conversion runs;
          # anything else is converted to m4a so every player can play it.
          "--format", "bestaudio[ext=m4a]/bestaudio/best",
          "--concurrent-fragments", "4",
          "--extract-audio",
          "--audio-format", EXTENSION,
          "--audio-quality", "0",
          "--restrict-filenames",
          "--no-progress",
          "--print-to-file", METADATA_FIELDS.join("\n"), metadata_file.to_s,
          "--ffmpeg-location", Rails.root.join("bin").to_s,
          "--output", work_dir.join(DOWNLOAD_NAME).to_s
        ]
        url = "https://www.youtube.com/watch?v=#{id}"
        env = { "TMP" => work_dir.to_s, "TEMP" => work_dir.to_s, "TMPDIR" => work_dir.to_s }

        log = work_dir.join("yt-dlp.log").to_s
        TimedProcess.run(*options, url,
          env: env, chdir: work_dir.to_s, out: log, err: log,
          timeout_seconds: DOWNLOAD_TIMEOUT_SECONDS)

        unless produced.file?
          Rails.logger.warn("[music] #{id} download failed: #{File.read(log).lines.last(3).join.strip}")
          return nil
        end

        # Copied then renamed so a half-written file never reads as cached.
        partial = "#{path(id)}.part"
        FileUtils.cp(produced, partial)
        FileUtils.mv(partial, path(id))
        metadata_file.file? ? File.read(metadata_file).lines.map(&:strip) : nil
      ensure
        FileUtils.rm_rf(work_dir) if work_dir
      end

      def tool(name)
        Rails.root.join("bin", name).to_s
      end
    end
  end
end
