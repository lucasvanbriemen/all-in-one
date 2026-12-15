# A file that came with an imported email. The bytes live on disk under
# storage/email_attachments; the row keeps what is needed to serve them.
class EmailAttachment < ApplicationRecord
  DIR = Rails.root.join("storage", "email_attachments")

  belongs_to :email

  # The decoded bytes, set when building from a message and written on create.
  attr_accessor :data

  before_create :write_file
  after_rollback :remove_file
  after_destroy_commit :remove_file

  def as_json(options = nil)
    super({ only: [ :id, :filename, :mimetype, :size, :inline ] }.merge(options || {}))
  end

  private

  def write_file
    self.id ||= SecureRandom.uuid
    FileUtils.mkdir_p(DIR)
    # Only the extension comes from the sender; the name on disk is ours.
    extension = File.extname(filename.to_s).gsub(/[^A-Za-z0-9.]/, "")[0, 16]
    self.path = DIR.join("#{id}#{extension}").to_s
    File.binwrite(path, data.to_s)
    self.size = File.size(path)
  end

  def remove_file
    FileUtils.rm_f(path) if path.present?
  end
end
