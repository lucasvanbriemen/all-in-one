require "test_helper"

class Imap::AttachmentsTest < ActiveSupport::TestCase
  setup do
    @dir = Dir.mktmpdir
    stub_const_dir(@dir)
  end

  teardown do
    stub_const_dir(@original_dir) if @original_dir
    FileUtils.rm_rf(@dir)
  end

  test "maps named attachments and nameless inline images" do
    attachments = mapper.attachments

    assert_equal [ "report.pdf", "attachment-2.png" ], attachments.map(&:filename)
    assert_equal [ "application/pdf", "image/png" ], attachments.map(&:mimetype)
    assert_equal [ nil, "logo@example" ], attachments.map(&:content_id)
    assert_equal "%PDF-1.4 fake", attachments.first.data
  end

  test "importer stores attachments with the email and the body shows inline images" do
    importer = Imap::Importer.new(ImapCredential.new(profile_id: 7), client: Object.new)
    email = importer.send(:persist, mapper)

    assert_equal 2, email.attachments.count
    pdf = email.attachments.find_by(filename: "report.pdf")
    assert_equal "%PDF-1.4 fake", File.binread(pdf.path)
    assert pdf.path.start_with?(@dir)

    logo = email.attachments.find_by(content_id: "logo@example")
    assert_includes email.html_body_with_attachments("https://app.test"), "https://app.test/email_attachments/#{logo.id}"

    paths = email.attachments.map(&:path)
    email.destroy
    paths.each { |path| assert_not File.exist?(path) }
  end

  test "a failed file write stores neither the email nor its files" do
    File.stub(:binwrite, ->(*) { raise Errno::ENOSPC }) do
      importer = Imap::Importer.new(ImapCredential.new(profile_id: 7), client: Object.new)
      assert_raises(Errno::ENOSPC) { importer.send(:persist, mapper) }
    end

    assert_not Email.exists?(message_id: "<attachments@example>")
    assert_empty Dir.children(@dir)
  end

  private

  def stub_const_dir(dir)
    @original_dir ||= EmailAttachment::DIR
    EmailAttachment.send(:remove_const, :DIR)
    EmailAttachment.const_set(:DIR, Pathname.new(dir))
  end

  def mapper
    Imap::MessageMapper.new(raw_message, profile_id: 7)
  end

  def raw_message
    <<~MAIL.gsub("\n", "\r\n")
      From: Sender <sender@example.com>
      To: me@example.com
      Subject: With files
      Message-ID: <attachments@example>
      MIME-Version: 1.0
      Content-Type: multipart/mixed; boundary="outer"

      --outer
      Content-Type: multipart/related; boundary="inner"

      --inner
      Content-Type: text/html; charset=UTF-8

      <p>Hi</p><img src="cid:logo@example">
      --inner
      Content-Type: image/png
      Content-Transfer-Encoding: base64
      Content-ID: <logo@example>

      iVBORw0KGgo=
      --inner--
      --outer
      Content-Type: application/pdf; name="report.pdf"
      Content-Disposition: attachment; filename="report.pdf"
      Content-Transfer-Encoding: base64

      #{Base64.strict_encode64("%PDF-1.4 fake")}
      --outer--
    MAIL
  end
end
