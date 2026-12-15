class CreateEmailAttachments < ActiveRecord::Migration[8.0]
  def change
    # Random v4 UUIDs, like file_uploads: the download URL needs no login, so the id must not be guessable.
    create_table :email_attachments, id: { type: :string, limit: 36 } do |t|
      # emails.id is an unsigned bigint (it came from the Laravel project).
      t.bigint :email_id, unsigned: true, null: false
      t.string :filename, null: false
      t.string :mimetype
      t.bigint :size, null: false, default: 0
      # Content-ID without the angle brackets, which the HTML body references as "cid:<id>".
      t.string :content_id
      t.boolean :inline, null: false, default: false
      t.string :path, null: false
      t.timestamps
    end
    add_index :email_attachments, :email_id
    add_foreign_key :email_attachments, :emails, on_delete: :cascade
  end
end
