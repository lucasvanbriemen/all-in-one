module Assistant
  # The good-morning briefing takes minutes to make, so it's made before the alarm and kept here until it rings.
  # Without one (Claude or the voice connector is down) the alarm plays a fixed recording.
  class MorningSound
    FOLDER = Rails.root.join("tmp/assistant")
    FALLBACK = Rails.root.join("voice-connector/voices/wake-up.wav")

    class << self
      def keep(alarm, audio)
        FOLDER.mkpath
        # Left behind by alarms that were cancelled or already rang.
        FOLDER.glob("morning-*").each { |file| file.delete if file.mtime < 1.day.ago }
        part = FOLDER.join("morning-#{alarm.id}.part")
        part.binwrite(audio)
        part.rename(path(alarm)) # in one go, so the alarm never plays half a file
      end

      def for(alarm)
        (path(alarm).exist? ? path(alarm) : FALLBACK).binread
      end

      private

      def path(alarm) = FOLDER.join("morning-#{alarm.id}.wav")
    end
  end
end
