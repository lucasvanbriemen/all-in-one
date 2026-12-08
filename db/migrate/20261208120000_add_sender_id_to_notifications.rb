class AddSenderIdToNotifications < ActiveRecord::Migration[8.0]
  def change
    add_column :notifications, :sender_id, :string
  end
end
