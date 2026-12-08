import Foundation
import Intents
import UserNotifications

// Runs before a chat push is shown and turns it into a communication
// notification: the sender's picture takes the place of the app icon (which
// shrinks to a badge in the corner), and in a group chat the group's name and
// picture lead. Shared between the iOS and macOS extension targets.
//
// The server only sets mutable-content on chat messages and puts what this
// needs under "communication" (see Notification#communication in Rails).
// Anything missing or failing falls back to the push exactly as it arrived.
final class NotificationService: UNNotificationServiceExtension {
    // The system allows about 30 seconds in all; a slow picture isn't worth
    // holding the notification back that long.
    private static let downloadTimeout: TimeInterval = 8

    private var contentHandler: ((UNNotificationContent) -> Void)?
    private var original: UNNotificationContent?
    private let lock = NSLock()

    override func didReceive(_ request: UNNotificationRequest,
                             withContentHandler contentHandler: @escaping (UNNotificationContent) -> Void) {
        self.contentHandler = contentHandler
        original = request.content

        guard let info = request.content.userInfo["communication"] as? [String: Any],
              let senderId = info["sender_id"] as? String,
              let conversationId = info["conversation_id"] as? String else {
            deliver(request.content)
            return
        }

        let senderName = info["sender_name"] as? String ?? request.content.title
        let groupName = info["group_name"] as? String

        Task {
            async let senderImage = Self.image(at: info["sender_avatar_url"] as? String)
            async let groupImage = Self.image(at: info["group_avatar_url"] as? String)

            let sender = INPerson(
                personHandle: INPersonHandle(value: senderId, type: .unknown),
                nameComponents: nil,
                displayName: senderName,
                image: await senderImage,
                contactIdentifier: nil,
                customIdentifier: senderId
            )

            // A group needs the recipients listed (more than one) and a name;
            // a one-on-one chat has neither.
            var recipients: [INPerson]? = nil
            if groupName != nil {
                let me = INPerson(
                    personHandle: INPersonHandle(value: "me", type: .unknown),
                    nameComponents: nil,
                    displayName: nil,
                    image: nil,
                    contactIdentifier: nil,
                    customIdentifier: "me",
                    isMe: true,
                    suggestionType: .none
                )
                recipients = [me, sender]
            }

            let intent = INSendMessageIntent(
                recipients: recipients,
                outgoingMessageType: .outgoingMessageText,
                content: request.content.body,
                speakableGroupName: groupName.map { INSpeakableString(spokenPhrase: $0) },
                conversationIdentifier: conversationId,
                serviceName: info["service"] as? String,
                sender: sender,
                attachments: nil
            )
            // macOS has no API for a group picture; there the sender's shows.
            #if os(iOS)
            if groupName != nil, let image = await groupImage {
                intent.setImage(image, forParameterNamed: \.speakableGroupName)
            }
            #endif

            let interaction = INInteraction(intent: intent, response: nil)
            interaction.direction = .incoming
            // Donating is what lets the system show it as a message; a failed
            // donation still leaves the updated content worth trying.
            try? await interaction.donate()

            do {
                deliver(try request.content.updating(from: intent))
            } catch {
                deliver(request.content)
            }
        }
    }

    override func serviceExtensionTimeWillExpire() {
        if let original { deliver(original) }
    }

    // Called at most once, whichever of the work and the timeout finishes first.
    private func deliver(_ content: UNNotificationContent) {
        lock.lock()
        let handler = contentHandler
        contentHandler = nil
        lock.unlock()
        handler?(content)
    }

    private static func image(at urlString: String?) async -> INImage? {
        guard let urlString, let url = URL(string: urlString) else { return nil }

        var request = URLRequest(url: url, timeoutInterval: downloadTimeout)
        request.cachePolicy = .returnCacheDataElseLoad
        guard let (data, response) = try? await URLSession.shared.data(for: request),
              let http = response as? HTTPURLResponse, http.statusCode == 200,
              !data.isEmpty else { return nil }
        return INImage(imageData: data)
    }
}
