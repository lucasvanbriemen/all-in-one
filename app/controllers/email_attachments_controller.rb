class EmailAttachmentsController < ApplicationController
  # Loaded by <img src> inside the email web view, which sends no auth header.
  # The random UUID is the secret, as with FilesController.
  skip_before_action :require_login, only: :show

  # Types safe to show in the browser. Anything else (HTML, SVG, ...) is
  # written by the sender and would run on our origin, so it is downloaded.
  INLINE_TYPES = %r{\A(image/(png|jpe?g|gif|webp|heic|bmp)|application/pdf|audio/[\w.+-]+|video/[\w.+-]+|text/plain)\z}

  def show
    attachment = EmailAttachment.find(params[:id])
    type = attachment.mimetype.presence || "application/octet-stream"
    inline = params[:download].blank? && type.match?(INLINE_TYPES)

    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Content-Security-Policy"] = "sandbox"
    send_file attachment.path, filename: attachment.filename, type: type, disposition: inline ? "inline" : "attachment"
  end
end
