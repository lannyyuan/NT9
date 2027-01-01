import UIKit
import WebKit
import CoreBluetooth
import Security

@main
final class App: UIResponder, UIApplicationDelegate {
    func application(_ application: UIApplication, configurationForConnecting session: UISceneSession, options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let config = UISceneConfiguration(name: nil, sessionRole: session.role)
        config.delegateClass = Scene.self
        return config
    }
}

final class Scene: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    let controller = Remote()
    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        let window = RemoteWindow(windowScene: scene)
        window.rootViewController = controller
        window.makeKeyAndVisible()
        self.window = window
    }
    func sceneDidBecomeActive(_ scene: UIScene) { controller.activate(true) }
    func sceneWillResignActive(_ scene: UIScene) { controller.resign() }
    func sceneDidEnterBackground(_ scene: UIScene) { controller.suspend() }
    func sceneDidDisconnect(_ scene: UIScene) { controller.suspend() }
}

// Consume the entire waking gesture before UIKit delivers it to WKWebView.
// Normal edge gestures remain under system control.
final class RemoteWindow: UIWindow {
    private var wakingTouch = false
    private var wakingPress = false
    override func sendEvent(_ event: UIEvent) {
        guard let remote = rootViewController as? Remote else { return super.sendEvent(event) }
        if event.type == .touches, let touches = event.allTouches {
            let end = touches.allSatisfy { $0.phase == .ended || $0.phase == .cancelled }
            wakingTouch = remote.input(touch: !end) || wakingTouch
            if wakingTouch { if end { wakingTouch = false }; return }
        } else if let presses = event as? UIPressesEvent {
            let end = presses.allPresses.allSatisfy { $0.phase == .ended || $0.phase == .cancelled }
            wakingPress = remote.input(press: !end) || wakingPress
            if wakingPress { if end { wakingPress = false }; return }
        }
        super.sendEvent(event)
    }
}

// A selected page is a candidate. Only a profile-matched NT9 ready frame
// commits it. Build 11's "host" can name a failed attempt, so it is merely
// a first-launch hint and can never become a rollback target by itself.
private struct HostSelection {
    static let profiles = [2:"NT9", 3:"NT9 Leo", 4:"NT9-I"]
    private let defaults: UserDefaults
    private(set) var selected: Int
    private(set) var lastReady: Int?
    var fallback: Int? { selected == lastReady ? nil : lastReady }

    init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
        let saved = defaults.integer(forKey: "lastReadyHost")
        let hint = defaults.integer(forKey: "host")
        lastReady = Self.profiles[saved] == nil ? nil : saved
        let current=defaults.integer(forKey:"selectedHost134")
        selected = Self.profiles[current] != nil ? current : lastReady ?? (Self.profiles[hint] == nil ? 2 : hint)
    }

    mutating func select(_ slot: Int) -> Bool {
        guard Self.profiles[slot] != nil else { return false }
        selected = slot
        defaults.set(slot,forKey:"selectedHost134")
        return true
    }

    mutating func ready(_ slot: Int) -> Bool {
        guard selected == slot else { return false }
        if lastReady != slot {
            lastReady = slot
            defaults.set(slot, forKey: "lastReadyHost")
            defaults.set(slot, forKey: "host")
        }
        return true
    }
}

final class Remote: UIViewController, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    private var web: WKWebView?
    private var radio: Radio?
    private var selection = HostSelection()
    private var localLink: LocalLink?
    private var lanToken = 0
    private var focused = false
    private var base: URL!
    private var loadingBundle = false
    private static let deviceChoices = [
        "deviceLanguage": ["en","zh-CN","zh-TW","ja","ko","fr","de","es","pt","it","ru"],
        "deviceTheme": ["mono","cool","warm"]
    ]
    private func preference(_ key: String) -> String {
        guard let value = UserDefaults.standard.string(forKey: key),
              Self.deviceChoices[key]?.contains(value) == true else { return "" }
        return value
    }
    private var dedicated = UserDefaults.standard.object(forKey: "dedicated") as? Bool ?? true
    private var active = false
    private var touching = false
    private var pressing = false
    private var dimTimer: Timer?
    private let shade = UIView()
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { dedicated ? .landscape : .all }
    override var preferredInterfaceOrientationForPresentation: UIInterfaceOrientation { dedicated ? .landscapeRight : .portrait }
    override var prefersStatusBarHidden: Bool { dedicated }
    override var prefersHomeIndicatorAutoHidden: Bool { dedicated }
    private func display() {
        setNeedsStatusBarAppearanceUpdate()
        setNeedsUpdateOfHomeIndicatorAutoHidden()
        setNeedsUpdateOfSupportedInterfaceOrientations()
        if active && dedicated {
            view.window?.windowScene?.requestGeometryUpdate(.iOS(interfaceOrientations: .landscape))
        }
        power()
        _ = input()
    }
    @objc private func power() {
        let state = UIDevice.current.batteryState
        UIApplication.shared.isIdleTimerDisabled = active && dedicated && (state == .charging || state == .full)
    }
    func input(touch: Bool? = nil, press: Bool? = nil) -> Bool {
        if let touch { touching = touch }
        if let press { pressing = press }
        let consumed = !shade.isHidden
        if consumed { shade.isHidden = true }
        dimTimer?.invalidate()
        guard active && dedicated && !touching && !pressing else { return consumed }
        dimTimer = Timer.scheduledTimer(withTimeInterval: 60, repeats: false) { [weak self] _ in
            guard let self, self.active, self.dedicated else { return }
            self.releaseKeys()
            self.shade.isHidden = false
        }
        return consumed
    }
    func resign() {
        // Bluetooth / system sheets temporarily take focus. End input and
        // capture immediately, but keep the transport until backgrounding.
        focused = false
        touching = false
        pressing = false
        releaseKeys()
        web?.setMicrophoneCaptureState(.none, completionHandler: nil)
    }
    func activate(_ on: Bool) {
        loadViewIfNeeded()
        active = on
        focused = on
        if !on {
            touching = false
            pressing = false
            releaseKeys()
        } else if web == nil { show(selection.selected) }
        UIDevice.current.isBatteryMonitoringEnabled = on
        display()
        web?.evaluateJavaScript("window.nativeActive?.(\(on))")
        if !on {
            web?.setMicrophoneCaptureState(.none, completionHandler: nil)
            radio?.close()
            radio = nil
        }
    }
    func suspend() {
        activate(false)
        discardPage()
    }
    private func restoreHost() {
        guard let previous = selection.fallback else { return }
        stage("host-restoring")
        show(previous)
    }
    private func discardPage() {
        localLink?.close();localLink=nil;lanToken=0
        web?.configuration.userContentController.removeScriptMessageHandler(forName: "nt9")
        web?.setMicrophoneCaptureState(.none, completionHandler: nil)
        web?.stopLoading()
        web?.removeFromSuperview()
        web = nil
    }
    func webViewWebContentProcessDidTerminate(_ page: WKWebView) {
        guard page === web else { return }
        radio?.close()
        radio = nil
        discardPage()
        if active { show(selection.selected) }
    }
    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        shade.isHidden = true
        shade.backgroundColor = UIColor.black.withAlphaComponent(0.87)
        shade.isUserInteractionEnabled = false
        shade.frame = view.bounds
        shade.autoresizingMask = [.flexibleWidth,.flexibleHeight]
        view.addSubview(shade)
        NotificationCenter.default.addObserver(self, selector: #selector(power), name: UIDevice.batteryStateDidChangeNotification, object: nil)
    }
    private func show(_ id: Int) {
        guard selection.select(id) else { return }
        radio?.close()
        radio = nil
        discardPage()
        func resource(_ name: String, _ ext: String, in directory: String? = nil) -> String? {
            guard let url = Bundle.main.url(forResource: name, withExtension: ext, subdirectory: directory) else { return nil }
            return try? String(contentsOf: url, encoding: .utf8)
        }
        guard let address = resource(String(id), "url", in: "assets"),
              let origin = URL(string: address), origin.scheme == "https", origin.host != nil,
              origin.port != nil, origin.path(percentEncoded: false) == "/r6/",
              let html = resource(String(id), "html", in: "assets"),
              let audio = resource("PhoneAudio", "js") else {
            let message = UILabel(frame: view.bounds)
            message.text = "NT9 · Missing or invalid app resources"
            message.textAlignment = .center
            message.textColor = .white
            message.autoresizingMask = [.flexibleWidth, .flexibleHeight]
            view.insertSubview(message, belowSubview: shade)
            return
        }
        base = origin
        let configuration = WKWebViewConfiguration()
        configuration.userContentController.addUserScript(WKUserScript(
            source: """
            window.nt9FallbackSlot = \(selection.fallback ?? 0);
            window.nt9DeviceLanguage = '\(preference("deviceLanguage"))';
            window.nt9DeviceTheme = '\(preference("deviceTheme"))';
            """,
            injectionTime: .atDocumentStart, forMainFrameOnly: true))
        configuration.userContentController.addUserScript(WKUserScript(
            source: audio,
            injectionTime: .atDocumentEnd, forMainFrameOnly: true))
        configuration.userContentController.add(self, name: "nt9")
        let page = WKWebView(frame: .zero, configuration: configuration)
        web = page
        page.navigationDelegate = self
        page.uiDelegate = self
        // The constraints below already exclude the notch and home indicator.
        page.scrollView.contentInsetAdjustmentBehavior = .never
        page.scrollView.bounces = false
        page.allowsLinkPreview = false
        view.insertSubview(page, belowSubview: shade)
        page.translatesAutoresizingMaskIntoConstraints = false
        let area = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            page.leadingAnchor.constraint(equalTo: area.leadingAnchor),
            page.trailingAnchor.constraint(equalTo: area.trailingAnchor),
            page.topAnchor.constraint(equalTo: area.topAnchor),
            page.bottomAnchor.constraint(equalTo: area.bottomAnchor)
        ])
        loadingBundle = true
        // Keep the real origin for IndexedDB and media permissions without fetching LAN HTML.
        page.loadSimulatedRequest(URLRequest(url: base), responseHTML: html)
    }
    func webView(_ page: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        // Allow exactly the initial bundled main frame. No links, frames or redirects.
        let allow = page === web && loadingBundle && action.targetFrame?.isMainFrame == true &&
            action.request.url == base && action.navigationType == .other
        if allow { loadingBundle = false }
        decisionHandler(allow ? .allow : .cancel)
    }
    private func trusted(_ origin: WKSecurityOrigin) -> Bool {
        origin.protocol == "https" && origin.host == base.host && origin.port == base.port
    }
    func webView(_ page: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin,
                 initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType,
                 decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        let allowPrompt = active && focused && page === web && frame.isMainFrame && type == .microphone &&
            trusted(origin) && trusted(frame.securityOrigin)
        decisionHandler(allowPrompt ? .prompt : .deny)
    }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        let origin = message.frameInfo.securityOrigin
        guard message.webView === web, message.frameInfo.isMainFrame,
              trusted(origin),
              let json = message.body as? String, json.utf8.count <= 6144,
              let args = try? JSONDecoder().decode([String].self, from: Data(json.utf8)), args.count == 3, let token = Int(args[2]) else { return }
        // A page can finish loading after a permission prompt has interrupted the scene.
        if args[0] == "ready" {
            stage("page-ready")
            web?.evaluateJavaScript("window.nativeMode?.(\(dedicated)); window.nativeActive?.(\(active))")
            return
        }
        guard active, let page = web else { return }
        if ["write","audio","notify","close"].contains(args[0]) && radio?.token != token { return }
        switch args[0] {
        case "deviceLanguage", "deviceTheme":
            if Self.deviceChoices[args[0]]?.contains(args[1]) == true {
                UserDefaults.standard.set(args[1], forKey: args[0])
            }
        case "micStage":
            let allowed = ["hold-release","tap-latched","tap-stop","cancelled","host-key","phone-start","unsupported","ready","level","signal","stop","busy","driver","capture","timeout","error","failed","drop-encoder","drop-queue","drop-stale"]
            if allowed.contains(args[1]) { stage("mic-" + args[1]) }
        case "dedicated":
            dedicated = args[1] == "1"
            UserDefaults.standard.set(dedicated, forKey: "dedicated")
            display()
        case "host": if let id = Int(args[1]) { show(id) }
        case "hostReady":
            guard let slot = Int(args[1]), selection.ready(slot) else { return }
            page.evaluateJavaScript("window.nt9FallbackSlot = 0")
            stage("host-ready-\(slot)-" + (localLink == nil ? "ble" : "wifi"))
        case "hostBack": restoreHost()
        case "lanOpen":
            guard token>lanToken else {return}
            lanToken=token;localLink?.close()
            radio?.close();radio=nil
            let selected=selection.selected
            localLink=LocalLink(slot:selected){ [weak self, weak page] op, data in
                guard let self,let page,page===self.web,self.active,self.lanToken==token,
                      let encoded=try? JSONEncoder().encode(data),let js=String(data:encoded,encoding:.utf8) else {return}
                if op=="open"||op=="closed"{stage("wifi-"+op)}
                page.evaluateJavaScript("window.nt9LAN?.(\(token),'\(op)',\(js))")
            }
            stage("wifi-start")
            localLink?.start()
        case "lanSend":
            if token==lanToken {localLink?.send(args[1])}
        case "lanClose":
            if token==lanToken {localLink?.close();localLink=nil}

        case "connect":
            localLink?.close();localLink=nil
            radio?.close()
            guard let name = HostSelection.profiles[selection.selected] else { return }
            radio = Radio(page: page, name: name, id: args[1], token: token)
        case "notify": radio?.subscribe()
        case "write": radio?.write(args[1])
        case "audio": radio?.writeAudio(args[1])
        case "close": radio?.close(); radio = nil
        default: break
        }
    }
    func releaseKeys() { web?.evaluateJavaScript("window.nativeKey?.(-1,false)") }
    private func keys(_ presses: Set<UIPress>, down: Bool) -> Set<UIPress> {
        var rest = presses
        for p in presses {
            guard let code = p.key?.keyCode.rawValue, (58...62).contains(code) else { continue }
            web?.evaluateJavaScript("window.nativeKey?.(\(code-58),\(down))")
            rest.remove(p)
        }
        return rest
    }
    override func pressesBegan(_ presses: Set<UIPress>, with event: UIPressesEvent?) {
        super.pressesBegan(keys(presses, down: true), with: event)
    }
    override func pressesEnded(_ presses: Set<UIPress>, with event: UIPressesEvent?) {
        super.pressesEnded(keys(presses, down: false), with: event)
    }
    override func pressesCancelled(_ presses: Set<UIPress>, with event: UIPressesEvent?) {
        releaseKeys()
        super.pressesCancelled(presses, with: event)
    }
}

final class Radio: NSObject, CBCentralManagerDelegate, CBPeripheralDelegate {
    private weak var page: WKWebView?
    private var manager: CBCentralManager!
    private var device: CBPeripheral?
    private var pendingWrite = false
    // At most one unsubmitted whole datagram. The bridge serializes control
    // writes with media, but never waits for a radio ACK for media commands.
    private var pendingAudio: Data?
    private var audioLimit = 0
    private var subscribed = false
    private var received = false
    private var deadline: Timer?
    private func armTimeout(_ seconds: TimeInterval) {
        deadline?.invalidate()
        deadline = Timer.scheduledTimer(withTimeInterval: seconds, repeats: false) { [weak self] _ in
            self?.lost()
        }
    }
    private var rx: CBCharacteristic?
    private var tx: CBCharacteristic?
    private let name: String
    private let id: String
    private let ids = (0...2).map { CBUUID(string: "7a2b110\($0)-85fe-43a9-bbc4-1e1917499431") }
    let token: Int
    init(page: WKWebView, name: String, id: String, token: Int) {
        self.token = token
        self.page = page
        self.name = name
        self.id = id
        super.init()
        stage("connect")
        manager = CBCentralManager(delegate: self, queue: .main,
                                   options: [CBCentralManagerOptionShowPowerAlertKey: false])
    }
    private func emit(_ kind: String, _ value: String = "") {
        page?.callAsyncJavaScript("window.radioEvent(kind,value,token)", arguments: ["kind":kind,"value":value,"token":token], in: nil, in: .page, completionHandler: nil)
    }
    func close() {
        deadline?.invalidate()
        pendingAudio = nil
        audioLimit = 0
        page = nil
        device?.delegate = nil
        manager.delegate = nil
        if manager.state == .poweredOn {
            manager.stopScan()
            if let p = device { manager.cancelPeripheralConnection(p) }
        }
    }
    private func lost() { stage("lost"); emit("lost"); close() }
    func centralManagerDidUpdateState(_ central: CBCentralManager) {
        guard page != nil else { return }
        if central.state == .unknown && device == nil { return }
        guard central.state == .poweredOn else { return lost() }
        guard device == nil else { return }
        if !id.isEmpty {
            guard let uuid = UUID(uuidString: id) else { return lost() }
            armTimeout(8)
            if let p = central.retrievePeripherals(withIdentifiers: [uuid]).first { return open(p) }
        }
        stage("scan")
        central.scanForPeripherals(withServices: [ids[0]])
    }
    func centralManager(_ central: CBCentralManager, didDiscover p: CBPeripheral, advertisementData: [String:Any], rssi RSSI: NSNumber) {
        guard page != nil, device == nil else { return }
        let advertised = advertisementData[CBAdvertisementDataLocalNameKey] as? String ?? p.name
        // A cache miss must never switch a saved connection to a namesake.
        if id.isEmpty && advertised != name { stage(advertised == nil ? "unnamed" : "other-name") }
        if id.isEmpty ? advertised == name : p.identifier == UUID(uuidString: id) { open(p) }
    }
    private func open(_ p: CBPeripheral) {
        stage("match")
        manager.stopScan()
        device = p
        p.delegate = self
        manager.connect(p)
    }
    func centralManager(_ central: CBCentralManager, didConnect p: CBPeripheral) {
        guard page != nil, p === device else { return }
        stage("connected")
        p.discoverServices([ids[0]])
    }
    func peripheral(_ p: CBPeripheral, didModifyServices invalidatedServices: [CBService]) {
        if p === device && invalidatedServices.contains(where: { $0.uuid == ids[0] }) { lost() }
    }
    func centralManager(_ central: CBCentralManager, didFailToConnect p: CBPeripheral, error: Error?) { lost() }
    func centralManager(_ central: CBCentralManager, didDisconnectPeripheral p: CBPeripheral, error: Error?) { stage("disconnect-" + String((error as NSError?)?.code ?? 0)); lost() }
    func peripheral(_ p: CBPeripheral, didDiscoverServices error: Error?) {
        guard page != nil, p === device, error == nil, let service = p.services?.first(where: {$0.uuid == ids[0]}) else { return lost() }
        stage("services")
        p.discoverCharacteristics([ids[1],ids[2]], for: service)
    }
    func peripheral(_ p: CBPeripheral, didDiscoverCharacteristicsFor service: CBService, error: Error?) {
        guard page != nil, p === device, service.uuid == ids[0] else { return }
        rx = service.characteristics?.first { $0.uuid == ids[1] }
        tx = service.characteristics?.first { $0.uuid == ids[2] }
        guard error == nil, rx?.properties.contains(.write) == true,
              tx?.properties.contains(.notify) == true else { return lost() }
        deadline?.invalidate()
        stage("characteristics")
        emit("ok",p.identifier.uuidString)
    }
    func subscribe() {
        guard !subscribed, let c = tx else { return lost() }
        stage("notify-request")
        device?.setNotifyValue(true, for: c)
    }
    func peripheral(_ p: CBPeripheral, didUpdateNotificationStateFor c: CBCharacteristic, error: Error?) {
        if let e = error as NSError? {
            stage((e.domain == CBATTErrorDomain ? "ATT-" : "CB-") + String(e.code))
        }
        guard error == nil, c === tx, c.isNotifying else { return lost() }
        guard !subscribed else { return }
        // Advertise the actual Write Command capacity, not the larger
        // long-write maximum. Hosts that lack this property use reliable writes.
        if let r = rx, r.properties.contains(.writeWithoutResponse) {
            audioLimit = min(244,p.maximumWriteValueLength(for: .withoutResponse))
            if audioLimit >= 141 { emit("audio-mtu",String(audioLimit)) }
        }
        stage("notify-ok")
        subscribed = true
        emit("ok")
    }
    // Only newline-delimited microphone data can take the fast path. Pair,
    // authorization, start, stop and all other controls keep .withResponse.
    func writeAudio(_ value: String) {
        guard subscribed, page != nil, !pendingWrite, pendingAudio == nil,
              let p = device, let data = Data(base64Encoded: value),
              data.count <= audioLimit, data.last == 10, !data.dropLast().contains(10),
              let m = (try? JSONSerialization.jsonObject(with: data)) as? [String:Any],
              m["v"] as? Int == 1, m["type"] as? String == "mic",
              (m["op"] as? String == "data" || (m["op"] == nil && (m["sid"] as? Int ?? 0) > 0)),
              let conn = m["conn"] as? String, !conn.isEmpty,
              let i = m["i"] as? Int, i > 0,
              let frames = m["a"] as? [String], (1...2).contains(frames.count) else { return lost() }
        pendingAudio = data
        if p.canSendWriteWithoutResponse { submitAudio(p); return }
        // Do not let a stalled peripheral block a reliable stop indefinitely.
        deadline?.invalidate()
        deadline = Timer.scheduledTimer(withTimeInterval: 0.18, repeats: false) { [weak self] _ in
            guard let self, self.pendingAudio != nil else { return }
            self.pendingAudio = nil
            stage("mic-drop-credit")
            self.emit("ok","dropped")
        }
    }
    private func submitAudio(_ p: CBPeripheral) {
        guard p === device, let data = pendingAudio, let c = rx, p.canSendWriteWithoutResponse else { return }
        deadline?.invalidate()
        pendingAudio = nil
        p.writeValue(data,for:c,type:.withoutResponse)
        emit("ok")
    }
    func peripheralIsReady(toSendWriteWithoutResponse peripheral: CBPeripheral) {
        submitAudio(peripheral)
    }
    func write(_ value: String) {
        guard subscribed, !pendingWrite, pendingAudio == nil, let p = device, let c = rx, let data = Data(base64Encoded: value), !data.isEmpty,
              data.count <= p.maximumWriteValueLength(for: .withResponse) else { return lost() }
        pendingWrite = true
        armTimeout(6)
        p.writeValue(data, for: c, type: .withResponse)
    }
    func peripheral(_ p: CBPeripheral, didWriteValueFor c: CBCharacteristic, error: Error?) {
        guard pendingWrite, error == nil, c === rx else { return lost() }
        deadline?.invalidate()
        pendingWrite = false
        emit("ok",String(min(244,p.maximumWriteValueLength(for: .withResponse))))
    }
    func peripheral(_ p: CBPeripheral, didUpdateValueFor c: CBCharacteristic, error: Error?) {
        guard error == nil, c === tx, let data = c.value else { return lost() }
        if !received { received = true; stage("first-data") }
        emit("data",data.base64EncodedString())
    }
}


// Fixed stage names only. No host, payload, identifiers or codes.
private var stages = [String]()
private func stage(_ name: String) {
    guard stages.last?.hasSuffix(" " + name) != true else { return }
    stages.append(String(Int(ProcessInfo.processInfo.systemUptime * 1000)) + " " + name)
    stages = Array(stages.suffix(48))
    if let url = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first {
        try? stages.joined(separator: "\n").write(to: url.appendingPathComponent("NT9-diagnostics.txt"), atomically: true, encoding: .utf8)
    }
}

// Only the selected profile's fixed endpoint can be opened. Never accept a URL from JS.
private final class LocalLink: NSObject, URLSessionWebSocketDelegate, @unchecked Sendable {
    static let routes: [Int:(String, String)] = [:] // LOCAL_ROUTES
    private let endpoint: URL
    private let anchor: SecCertificate
    private var session: URLSession?
    private var task: URLSessionWebSocketTask?
    private let deliver: (String, String) -> Void
    private var queued = 0
    init?(slot: Int, deliver: @escaping (String, String) -> Void) {
        guard let (host, pem) = Self.routes[slot],
              let url = URL(string:"wss://"+host+"/ws"),
              let der=Data(base64Encoded:pem), let ca=SecCertificateCreateWithData(nil,der as CFData) else {return nil}
        endpoint=url; anchor=ca; self.deliver=deliver
        super.init()
    }
    func start() {
        let config=URLSessionConfiguration.ephemeral
        config.urlCache=nil; config.httpCookieStorage=nil; config.urlCredentialStorage=nil
        config.timeoutIntervalForRequest=12
        let s=URLSession(configuration:config,delegate:self,delegateQueue:.main)
        session=s
        var req=URLRequest(url:endpoint)
        req.setValue("https://\(endpoint.host!):\(endpoint.port!)",forHTTPHeaderField:"Origin")
        let t=s.webSocketTask(with:req)
        t.maximumMessageSize=2*1024*1024
        task=t; t.resume(); read(t)
    }
    func urlSession(_ session:URLSession, task:URLSessionTask, willPerformHTTPRedirection response:HTTPURLResponse, newRequest request:URLRequest, completionHandler:@escaping (URLRequest?)->Void){completionHandler(nil)}
    func urlSession(_ session:URLSession,didReceive challenge:URLAuthenticationChallenge,completionHandler:@escaping(URLSession.AuthChallengeDisposition,URLCredential?)->Void){
        let p=challenge.protectionSpace
        guard self.session === session, p.authenticationMethod==NSURLAuthenticationMethodServerTrust,
              p.host==endpoint.host, p.port==endpoint.port, let trust=p.serverTrust,
              SecTrustSetPolicies(trust,SecPolicyCreateSSL(true,p.host as CFString))==errSecSuccess,
              SecTrustSetAnchorCertificates(trust,[anchor] as CFArray)==errSecSuccess,
              SecTrustSetAnchorCertificatesOnly(trust,true)==errSecSuccess,
              SecTrustSetNetworkFetchAllowed(trust,false)==errSecSuccess,
              SecTrustEvaluateWithError(trust,nil) else {
            completionHandler(.cancelAuthenticationChallenge,nil);return
        }
        completionHandler(.useCredential,URLCredential(trust:trust))
    }
    func urlSession(_ session:URLSession,webSocketTask t:URLSessionWebSocketTask,didOpenWithProtocol proto:String?){
        if task===t {deliver("open","")}
    }
    func urlSession(_ session:URLSession,webSocketTask t:URLSessionWebSocketTask,didCloseWith closeCode:URLSessionWebSocketTask.CloseCode,reason:Data?){fail(t)}
    func urlSession(_ session:URLSession,task t:URLSessionTask,didCompleteWithError error:Error?){
        if let socket=t as? URLSessionWebSocketTask {fail(socket)}
    }
    private func read(_ t:URLSessionWebSocketTask){
        t.receive { [weak self] result in
            DispatchQueue.main.async {
                guard let self, self.task===t else {return}
                switch result {
                case .success(.string(let text)):self.deliver("message",text);self.read(t)
                default:self.fail(t)
                }
            }
        }
    }
    func send(_ text:String){
        guard let t=task else {return}
        guard text.utf8.count<=2048,queued<64 else {fail(t);return}
        queued+=1
        t.send(.string(text)){[weak self] error in
            DispatchQueue.main.async {
                guard let self,self.task===t else{return}
                self.queued-=1
                if error != nil {self.fail(t)}else{self.deliver("sent","")}
            }
        }
    }
    private func fail(_ t:URLSessionWebSocketTask) {
        guard task===t else{return}
        close();deliver("closed","")
    }
    func close(){
        let old=task;task=nil
        old?.cancel(with:.goingAway,reason:nil)
        session?.invalidateAndCancel();session=nil
    }
}
