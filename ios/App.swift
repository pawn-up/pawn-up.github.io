import AuthenticationServices
import UIKit
import UniformTypeIdentifiers
import WebKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {}

@objc(SceneDelegate)
final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        let w = UIWindow(windowScene: scene)
        let main = MainController()
        main.invite = MainController.code(options.urlContexts)
        w.rootViewController = main
        w.makeKeyAndVisible()
        window = w
    }

    /// Einladung zum Spielen, während die App schon läuft.
    func scene(_ scene: UIScene, openURLContexts contexts: Set<UIOpenURLContext>) {
        if let code = MainController.code(contexts) { (window?.rootViewController as? MainController)?.join(code) }
    }
}

/// Liefert die mitgelieferten Dateien an die Web-App. Anfragen an pawnup:// verlassen das Gerät nie.
final class Files: NSObject, WKURLSchemeHandler {
    static let types = ["html": "text/html", "js": "text/javascript", "css": "text/css", "webp": "image/webp", "png": "image/png",
                        "svg": "image/svg+xml", "wasm": "application/wasm", "woff2": "font/woff2", "webmanifest": "application/manifest+json"]
    let root = Bundle.main.resourceURL!.appendingPathComponent("www", isDirectory: true).standardizedFileURL

    func webView(_ web: WKWebView, start task: WKURLSchemeTask) {
        let url = task.request.url!, file = root.appendingPathComponent(url.path).standardizedFileURL
        let data = file.path.hasPrefix(root.path + "/") ? try? Data(contentsOf: file) : nil
        let head = ["Content-Type": Files.types[file.pathExtension] ?? "text/plain; charset=utf-8", "Content-Length": String(data?.count ?? 0), "Cache-Control": "no-cache"]
        task.didReceive(HTTPURLResponse(url: url, statusCode: data == nil ? 404 : 200, httpVersion: "HTTP/1.1", headerFields: head)!)
        task.didReceive(data ?? Data())
        task.didFinish()
    }

    func webView(_ web: WKWebView, stop task: WKURLSchemeTask) {}
}

/// Zeigt die mitgelieferte Web-App. Nur Lichess-Aufgaben kommen aus dem Internet.
final class MainController: UIViewController, WKNavigationDelegate, WKScriptMessageHandler, UIDocumentPickerDelegate, ASWebAuthenticationPresentationContextProviding {
    static let start = URL(string: "pawnup://app/index.html")!
    static let maxBackup = 1_000_000
    /// Dieselben Funktionen, die in der APK Android bereitstellt. navigator.vibrate gibt es auf iOS sonst nicht.
    static let bridge = """
    (() => {
      const post = (k, v) => webkit.messageHandlers.app.postMessage([k, v]);
      window.iOSApp = { save: (name, text) => post('save', [name, text]), open: () => post('open', 0), bars: light => post('bars', light), login: url => post('login', url), share: text => post('share', text) };
      navigator.vibrate = p => { post('vibrate', [].concat(p)); return true; };
      try { navigator.audioSession.type = 'ambient'; } catch { /* älteres iOS */ }
    })();
    """
    /// Code einer Einladung, mit der die App gestartet wurde.
    var invite: String?
    private var web: WKWebView!
    private var light = false
    private var saving = false
    private var login: ASWebAuthenticationSession?
    private let tapLight = UIImpactFeedbackGenerator(style: .light), tapFirm = UIImpactFeedbackGenerator(style: .medium)

    static func code(_ contexts: Set<UIOpenURLContext>) -> String? {
        guard let url = contexts.first?.url, url.scheme == "de.pawnup.app", url.host == "join" else { return nil }
        let code = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first { $0.name == "c" }?.value ?? ""
        return code.range(of: "^[A-Za-z2-9]{6}$", options: .regularExpression) == nil ? nil : code
    }

    func join(_ code: String) { web.evaluateJavaScript("window.pawnupLogin && pawnupLogin('de.pawnup.app://join?c=\(code)')") }

    override var preferredStatusBarStyle: UIStatusBarStyle { light ? .darkContent : .lightContent }

    /// Auf dem iPad wie ein Spiel im Vollbild: ohne Statusleiste, der Home-Balken blendet sich aus.
    override var prefersStatusBarHidden: Bool { traitCollection.userInterfaceIdiom == .pad }
    override var prefersHomeIndicatorAutoHidden: Bool { traitCollection.userInterfaceIdiom == .pad }

    override func viewDidLoad() {
        super.viewDidLoad()
        let conf = WKWebViewConfiguration()
        conf.setURLSchemeHandler(Files(), forURLScheme: "pawnup")
        conf.mediaTypesRequiringUserActionForPlayback = []
        conf.allowsInlineMediaPlayback = true
        conf.dataDetectorTypes = []
        conf.userContentController.add(self, name: "app")
        conf.userContentController.addUserScript(WKUserScript(source: Self.bridge, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        if let invite { // nur beim ersten Laden melden
            conf.userContentController.addUserScript(WKUserScript(source: "{ let u = sessionStorage.getItem('invite') ? '' : 'de.pawnup.app://join?c=\(invite)'; iOSApp.pendingLogin = () => { const x = u; u = ''; sessionStorage.setItem('invite', '1'); return x; }; }", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        web = WKWebView(frame: view.bounds, configuration: conf)
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        web.navigationDelegate = self
        web.allowsLinkPreview = false
        web.isOpaque = false
        web.backgroundColor = UIColor(named: "Win")
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.bounces = false
        view.backgroundColor = UIColor(named: "Win")
        view.addSubview(web)
        web.load(URLRequest(url: Self.start))
    }

    func webView(_ web: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url, ["https", "mailto", "feather"].contains(url.scheme) else { return decisionHandler(.allow) }
        UIApplication.shared.open(url) { ok in
            if !ok && url.scheme == "feather" { web.evaluateJavaScript("window.pawnupUpdate && pawnupUpdate('feather', 0)") }
        }
        decisionHandler(.cancel)
    }

    /// iOS darf den Web-Prozess im Hintergrund beenden. Der Spielstand ist gespeichert, also einfach neu laden.
    func webViewWebContentProcessDidTerminate(_ web: WKWebView) { web.load(URLRequest(url: Self.start)) }

    func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let m = message.body as? [Any], m.count == 2, let kind = m[0] as? String else { return }
        switch kind {
        case "save":
            guard let v = m[1] as? [String], v.count == 2 else { return }
            save(name: v[0], text: v[1])
        case "open":
            saving = false
            show(UIDocumentPickerViewController(forOpeningContentTypes: [.json, .plainText, .data], asCopy: true))
        case "bars":
            light = m[1] as? Bool ?? false
            let c: UIColor = light ? .white : .black
            view.backgroundColor = c
            web.backgroundColor = c
            setNeedsStatusBarAppearanceUpdate()
        case "login": if let s = m[1] as? String, let url = URL(string: s), url.scheme == "https" { signIn(url) }
        case "share": if let text = m[1] as? String { share(text) }
        case "vibrate": vibrate(m[1] as? [Double] ?? [])
        default: break
        }
    }

    /// Anmeldung im Systembrowser-Fenster. Google erlaubt sie in einer eingebetteten Ansicht nicht.
    private func signIn(_ url: URL) {
        let s = ASWebAuthenticationSession(url: url, callbackURLScheme: "de.pawnup.app") { [weak self] back, _ in
            self?.login = nil
            self?.web.callAsyncJavaScript("window.pawnupLogin && pawnupLogin(url)", arguments: ["url": back?.absoluteString ?? "de.pawnup.app://login?error=cancelled"], in: nil, in: .page)
        }
        s.presentationContextProvider = self
        login = s
        s.start()
    }

    private func share(_ text: String) {
        guard presentedViewController == nil else { return }
        let sheet = UIActivityViewController(activityItems: [text], applicationActivities: nil)
        sheet.popoverPresentationController?.sourceView = view // auf dem iPad Pflicht
        sheet.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
        present(sheet, animated: true)
    }

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor { view.window ?? ASPresentationAnchor() }

    /// Muster wie bei navigator.vibrate: abwechselnd Dauer und Pause in Millisekunden.
    private func vibrate(_ pattern: [Double]) {
        var at = 0.0
        for (i, ms) in pattern.prefix(9).enumerated() {
            if i % 2 == 0 {
                let g = ms < 15 ? tapLight : tapFirm
                if at == 0 { g.impactOccurred() } else { DispatchQueue.main.asyncAfter(deadline: .now() + at / 1000) { g.impactOccurred() } }
            }
            at += ms
        }
    }

    private func save(name: String, text: String) {
        let file = FileManager.default.temporaryDirectory.appendingPathComponent((name as NSString).lastPathComponent)
        do { try Data(text.utf8).write(to: file, options: .atomic) } catch { return saved(false) }
        saving = true
        show(UIDocumentPickerViewController(forExporting: [file], asCopy: true))
    }

    private func show(_ picker: UIDocumentPickerViewController) {
        guard presentedViewController == nil else { return }
        picker.delegate = self
        present(picker, animated: true)
    }

    private func saved(_ ok: Bool) { web.evaluateJavaScript("window.pawnup && pawnup.saved(\(ok))") }

    func documentPicker(_ picker: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        if saving { return saved(true) }
        guard let url = urls.first else { return }
        let size = (try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
        let text = size <= Self.maxBackup ? (try? String(contentsOf: url, encoding: .utf8)) ?? "" : "" // leerer Text führt zur Fehlermeldung
        web.callAsyncJavaScript("window.pawnup && pawnup.loaded(text)", arguments: ["text": text], in: nil, in: .page)
    }

    func documentPickerWasCancelled(_ picker: UIDocumentPickerViewController) { if saving { saved(false) } }

    #if targetEnvironment(simulator)
    /// Nur im Simulator: führt das Prüfskript aus ios/check.sh aus und legt das Ergebnis ab.
    private var checked = false
    func webView(_ web: WKWebView, didFinish navigation: WKNavigation!) {
        guard !checked, let js = ProcessInfo.processInfo.environment["PAWNUP_CHECK"] else { return }
        checked = true
        web.callAsyncJavaScript(js, arguments: [:], in: nil, in: .page) { r in
            let out: String
            switch r { case .success(let v): out = "\(v)"; case .failure(let e): out = "FAIL \((e as NSError).userInfo)" }
            try? out.write(to: FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("check.txt"), atomically: true, encoding: .utf8)
        }
    }
    #endif
}
