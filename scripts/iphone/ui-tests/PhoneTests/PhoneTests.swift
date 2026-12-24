import XCTest

/// Does what only a finger on the screen can: taps in Safari's own bubble, swipes, opens the Files app.
/// ../../ui-tests.ts runs it and reads what it leaves in the `OUT` folder.
@MainActor
final class PhoneTests: XCTestCase {
	private let env = ProcessInfo.processInfo.environment
	/// Holds a word of the text that ui-tests.ts puts on the clipboard.
	private let pasted = "Ostrava"

	override func setUp() async throws {
		continueAfterFailure = false
	}

	override func tearDown() async throws {
		// The page may know its new text before it shows it.
		try await Task.sleep(nanoseconds: 1_000_000_000)
		keepPicture("end")
		// The Files app would open the page again at its next start.
		let close = XCUIApplication(bundleIdentifier: "com.apple.DocumentsApp")
			.buttons["QLOverlayDoneButtonAccessibilityIdentifier"].firstMatch
		if testName.hasPrefix("testFilesApp"), close.exists { close.tap() }
	}

	func testFingerSortsATable() throws {
		let safari = try show("PAGES", "/prices.html")
		let cheapest = safari.webViews.staticTexts["Notebook"].firstMatch
		let dearest = safari.webViews.staticTexts["Headphones"].firstMatch
		XCTAssertTrue(cheapest.waitForExistence(timeout: 60), "the table shows")
		XCTAssertGreaterThan(cheapest.frame.minY, dearest.frame.minY, "the file's own order")
		safari.webViews.buttons["Price"].firstMatch.tap()
		XCTAssertTrue(
			waitUntil { cheapest.frame.minY < dearest.frame.minY }, "a tap on Price puts the cheapest first")
	}

	func testFingerScrollsAWideTable() throws {
		let safari = try show("PAGES", "/orders.html")
		let last = safari.webViews.staticTexts["end-3"].firstMatch
		XCTAssertTrue(last.waitForExistence(timeout: 60), "the table shows")
		let screen = safari.frame
		XCTAssertGreaterThan(last.frame.minX, screen.maxX, "the last column starts beside the screen")
		for _ in 1...8 where last.frame.maxX > screen.maxX {
			let from = safari.coordinate(withNormalizedOffset: CGVector(dx: 0.8, dy: 0.5))
			let to = safari.coordinate(withNormalizedOffset: CGVector(dx: 0.2, dy: 0.5))
			from.press(forDuration: 0.05, thenDragTo: to)
		}
		XCTAssertTrue(waitUntil { last.frame.maxX <= screen.maxX }, "swipes reach the last column")
	}

	func testPasteBubble() throws {
		let safari = try copied("Copy a text")
		try open("APP", "/app")
		try pasteFromTile(safari)
		XCTAssertTrue(
			safari.webViews.staticTexts[pasted].firstMatch.waitForExistence(timeout: 20),
			"the pasted text opens")
		reload(safari)
		let kept = safari.webViews.staticTexts[pasted].firstMatch.exists
		note("after a reload the pasted text \(kept ? "shows" : "doesn't show")")
		keepPicture("reloaded")
		XCTAssertTrue(try stored("The text is kept", safari), "the app keeps an ordinary text")
	}

	/// Pastes a made-up access token, which the app may not keep: a reload has nothing of it.
	func testPastedTokenIsGone() throws {
		let safari = try copied("Copy a token")
		try open("APP", "/app")
		try pasteFromTile(safari)
		let claim = safari.webViews.staticTexts
			.matching(NSPredicate(format: "label CONTAINS 'ann-example'")).firstMatch
		XCTAssertTrue(claim.waitForExistence(timeout: 20), "the token opens")
		keepPicture("pasted")
		reload(safari)
		XCTAssertFalse(claim.exists, "nothing of the token shows after a reload")
		keepPicture("reloaded")
		XCTAssertTrue(try stored("The token is not kept", safari), "the app's storage has no token")
	}

	func testPasteBubbleDismissed() throws {
		let safari = try copied("Copy a text")
		try open("APP", "/app")
		let tile = try pasteTile(safari)
		let beside = try besideTile(safari)
		withoutIdleWaits {
			tile.tap()
			Thread.sleep(forTimeInterval: 2)
			keepPicture("bubble")
			beside.tap()
		}
		let field = safari.webViews.textViews["Paste here"].firstMatch
		XCTAssertTrue(field.waitForExistence(timeout: 20), "a field to paste into shows")
		keepPicture("refused")
		guard let (gesture, paste) = pasteMenu(field, safari) else {
			return XCTFail("the field offers Paste to a long press, a tap or a double tap")
		}
		note("the field offers Paste to \(gesture)")
		paste.tap()
		Thread.sleep(forTimeInterval: 2)
		keepPicture("pasted")
		XCTAssertTrue(
			safari.webViews.staticTexts[pasted].firstMatch.waitForExistence(timeout: 20),
			"the text pasted into the field opens")
	}

	/// Opens exported pages in Safari, where their scripts run: each word shows once, and nothing of the copy
	/// for where none runs. A damaged page keeps that copy, under a line that says what is wrong.
	func testPagesInSafari() throws {
		let safari = try show("PAGES", "/prices.html")
		for (page, words) in [("prices", prices), ("report", reportText), ("compared", compared)] {
			if page != "prices" { try open("PAGES", "/\(page).html") }
			let texts = safari.webViews.firstMatch.staticTexts
			XCTAssertTrue(texts[words[0]].firstMatch.waitForExistence(timeout: 60), "\(page) shows")
			// The page's words are known before they show.
			Thread.sleep(forTimeInterval: 3)
			keepPicture(page)
			XCTAssertEqual(notOnce(words, in: texts), [], "each word of \(page) shows once")
			XCTAssertEqual(texts.matching(plainCopy).count, 0, "nothing of the plain copy on \(page)")
		}
		try open("PAGES", "/damaged.html")
		let texts = safari.webViews.firstMatch.staticTexts
		let says = texts.matching(NSPredicate(format: "label BEGINSWITH 'This file is damaged'"))
		XCTAssertTrue(says.firstMatch.waitForExistence(timeout: 60), "the page says it is damaged")
		XCTAssertEqual(notOnce(prices, in: texts), [], "each word of the damaged page shows once")
	}

	func testAppOpensAnExample() throws {
		let safari = try show("APP", "/app?example=charts")
		XCTAssertTrue(
			safari.webViews.staticTexts["A total per group"].firstMatch.waitForExistence(timeout: 60),
			"the example shows")
	}

	/// Tells which fields offer Paste to a finger, and to which gesture: an ordinary one, and one that asks
	/// for no on-screen keyboard, as the app's own.
	func testPasteIntoAField() throws {
		let safari = try show("PAGES", "/clipboard.html")
		var found: [String] = []
		for name in ["Ordinary field", "Field without a keyboard"] {
			let field = safari.webViews.textViews[name].firstMatch
			XCTAssertTrue(field.waitForExistence(timeout: 60), "the page shows")
			let gesture = pasteMenu(field, safari)?.gesture
			keepPicture(name)
			found.append("\(name): \(gesture ?? "no gesture")")
			safari.webViews.staticTexts["Tap here to refuse"].firstMatch.tap()
		}
		note(found.joined(separator: ", "))
		XCTAssertFalse(found[0].hasSuffix("no gesture"), "an ordinary field offers Paste")
	}

	/// Tries the gestures that bring up a field's menu, until it has Paste. Gives the gesture and where Paste is.
	private func pasteMenu(
		_ field: XCUIElement, _ safari: XCUIApplication
	) -> (gesture: String, paste: XCUICoordinate)? {
		let gestures: [(String, () -> Void)] = [
			("a long press", { field.press(forDuration: 1.2) }),
			("a tap", { field.tap() }),
			("a second tap", { field.tap() }),
			("a double tap", { field.doubleTap() }),
			("a longer press", { field.press(forDuration: 2.5) })
		]
		for (gesture, make) in gestures {
			make()
			if let paste = pasteShown(safari, within: 8) { return (gesture, paste) }
		}
		keepTree(safari)
		return nil
	}

	/// Tries what the web app's Paste builds on, with a page that only reads the clipboard: Safari's
	/// bubble refuses the read when a tap goes beside it, and allows it when the tap goes on it.
	func testClipboardPage() throws {
		let safari = try show("PAGES", "/clipboard.html")
		let read = safari.webViews.buttons["Read the clipboard"].firstMatch
		try appears(read, safari, "the page shows")
		let beside = spot(safari.webViews.staticTexts["Tap here to refuse"].firstMatch)
		let place = try withoutIdleWaits {
			read.tap()
			let place = try bubble(safari)
			keepPicture("bubble")
			beside.tap()
			return place
		}
		XCTAssertTrue(
			safari.webViews.staticTexts["Refused: NotAllowedError"].firstMatch
				.waitForExistence(timeout: 20), "a tap beside the bubble refuses the read")
		withoutIdleWaits {
			read.tap()
			Thread.sleep(forTimeInterval: 2)
			place.tap()
		}
		XCTAssertTrue(
			safari.webViews.staticTexts
				.matching(NSPredicate(format: "label CONTAINS %@", pasted)).firstMatch
				.waitForExistence(timeout: 20), "a tap on the bubble gives the page the text")
	}

	// The Files app previews a page without running its scripts, and an exported page has to say what it
	// holds there too. The words are of the data in ../../data.ts.

	private let prices = [
		"Desk lamp", "Keyboard", "Water bottle", "Headphones", "Coffee beans", "Running shoes",
		"Notebook", "Umbrella", "53.30", "141.50"
	]
	private let report = ["Sales by region", "12,472.34", "5,754.07", "4,891.11", "3,270.13"]
	/// Holds the report's words outside its chart, whose figures XCUITest doesn't see where a script draws it.
	private let reportText = ["Sales by region", "Sixty made-up sales, added up for each region."]
	private let compared = ["Desk lamp", "Office chair", "Headphone hook", "Bookshelf"]
	/// Matches how the copy for where no script runs begins.
	private let plainCopy = NSPredicate(format: "label BEGINSWITH 'This is a plain copy'")

	func testFilesAppTable() throws { _ = try showsOnce("prices", prices) }
	func testFilesAppReport() throws { _ = try showsOnce("report", report) }
	func testFilesAppComparison() throws { _ = try showsOnce("compared", compared) }
	/// The page ends halfway, in the code: its data as text stands before that.
	func testFilesAppDamagedPage() throws { _ = try showsOnce("damaged", prices) }

	/// Of many rows the copy holds the first, and says so. The table scrolls sideways to its last column.
	func testFilesAppManyRows() throws {
		let files = try showsOnce("orders", ["ORD-00001", "PX990308", "ORD-00100", "end-100"])
		let texts = files.webViews.firstMatch.staticTexts
		let some = NSPredicate(format: "label BEGINSWITH 'Showing the first 100 of 10,000'")
		XCTAssertGreaterThan(texts.matching(some).count, 0, "the page says how many rows it shows")
		keepPicture("opened")
		let row = texts["ORD-00003"].firstMatch
		let last = texts["end-3"].firstMatch
		XCTAssertGreaterThan(last.frame.minX, files.frame.maxX, "the last column starts beside the screen")
		for _ in 1...8 where last.frame.maxX > files.frame.maxX { swipeLeft(files, at: row.frame.midY) }
		XCTAssertTrue(
			waitUntil { last.isHittable && last.frame.maxX <= files.frame.maxX },
			"swipes reach the last column")
	}

	/// Drags a finger over most of the screen's width, at the height `y`.
	private func swipeLeft(_ app: XCUIApplication, at y: Double) {
		let from = app.coordinate(withNormalizedOffset: CGVector(dx: 0, dy: 0))
			.withOffset(CGVector(dx: app.frame.width * 0.8, dy: y))
		from.press(
			forDuration: 0.05,
			thenDragTo: from.withOffset(CGVector(dx: app.frame.width * -0.6, dy: 0)))
	}

	/// Names each of the `words` that doesn't show just once, and how often it does.
	private func notOnce(_ words: [String], in texts: XCUIElementQuery) -> [String] {
		words.compactMap { word in
			let count = texts.matching(NSPredicate(format: "label == %@", word)).count
			return count == 1 ? nil : "\(word) \(count) times"
		}
	}

	/// Fails unless the page `name`, opened in the Files app, shows each of the `words`, and shows it once.
	private func showsOnce(_ name: String, _ words: [String]) throws -> XCUIApplication {
		let files = try openInFiles(name)
		let texts = files.webViews.firstMatch.staticTexts
		_ = texts[words[0]].firstMatch.waitForExistence(timeout: 20)
		keepTree(files)
		XCTAssertEqual(notOnce(words, in: texts), [], "each word shows once")
		return files
	}

	/// Tries what a page of plain HTML can do in the Files app: open a <details>, scroll a table
	/// sideways, show a picture it carries, run a script.
	func testFilesAppPlainPage() throws {
		let files = try openInFiles("plain")
		let opener = files.descendants(matching: .any)
			.matching(NSPredicate(format: "label CONTAINS 'Tap to open'")).firstMatch
		_ = opener.waitForExistence(timeout: 10)
		keepPicture("opened")
		keepTree(files)
		if !opener.exists {
			note("the preview tells the test nothing of its text: see the pictures")
			return
		}
		let script = files.staticTexts["Scripts run"].firstMatch.exists
		let noscript = files.staticTexts["This is the noscript text"].firstMatch.exists
		let css = files.staticTexts["CSS knows that scripts are off"].firstMatch.exists
		opener.tap()
		let inside = files.staticTexts["Shown once opened"].firstMatch
		let opens = waitUntil { inside.exists && inside.isHittable }
		keepPicture("details")
		// One that comes into view: a column scrolled out keeps the place of the edge it left by.
		let sixth = files.staticTexts["sixth column"].firstMatch
		let before = sixth.frame.minX
		swipeLeft(files, at: sixth.frame.midY)
		let scrolls = waitUntil { sixth.isHittable && sixth.frame.minX < before - 50 }
		note(
			"scripts \(script ? "run" : "don't run"), <noscript> \(noscript ? "shows" : "doesn't show"), "
				+ "@media (scripting: none) \(css ? "applies" : "doesn't apply"), "
				+ "<details> \(opens ? "opens" : "doesn't open"), "
				+ "the table \(scrolls ? "scrolls" : "doesn't scroll") sideways")
	}

	/// Tells whether the Files app shows what a page keeps in <noscript> for where scripts don't run.
	func testFilesAppNoscriptPage() throws {
		let files = try openInFiles("noscript")
		let always = files.staticTexts["Always there"].firstMatch.waitForExistence(timeout: 20)
		let kept = files.staticTexts["Kept in noscript"].firstMatch.waitForExistence(timeout: 10)
		let drawn = files.staticTexts["Drawn by script"].firstMatch.exists
		keepTree(files)
		note(
			"plain text \(always ? "shows" : "isn't found"), "
				+ "what is in <noscript> \(kept ? "shows" : "isn't found"), "
				+ "what a script draws \(drawn ? "shows" : "isn't found"): see the picture")
	}

	/// Opens the page `name` from "On My iPhone" in the Files app.
	private func openInFiles(_ name: String) throws -> XCUIApplication {
		let files = XCUIApplication(bundleIdentifier: "com.apple.DocumentsApp")
		files.launch()
		let page = files.cells
			.matching(NSPredicate(format: "label CONTAINS[c] %@", name)).firstMatch
		let phone = files.cells
			.matching(NSPredicate(format: "label CONTAINS 'On My iPhone'")).firstMatch
		let browse = files.tabBars.buttons["Browse"].firstMatch
		let close = files.buttons["QLOverlayDoneButtonAccessibilityIdentifier"].firstMatch
		// The app's first start shows Recents, and a later one may open the last page again, over the files.
		// Either takes a while before a tap does anything.
		let end = Date().addingTimeInterval(120)
		while !(page.waitForExistence(timeout: 5) && page.isHittable), Date() < end {
			if close.exists {
				close.tap()
			} else if phone.exists {
				phone.tap()
			} else if browse.exists {
				browse.tap()
			}
		}
		if !page.exists || !page.isHittable {
			throw skip(files, "did not find the page in the Files app")
		}
		page.tap()
		// By its title: what shows may be the page of an earlier test, opened again.
		if !files.navigationBars[name].firstMatch.waitForExistence(timeout: 30) {
			throw skip(files, "the Files app did not open the page")
		}
		return files
	}

	/// Opens a page in Safari: `path` at the address that the environment names `site`.
	private func show(_ site: String, _ path: String) throws -> XCUIApplication {
		let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
		// Opening an address starts Safari too, and waits for it longer than launch() does.
		safari.terminate()
		try open(site, path)
		XCTAssertTrue(safari.wait(for: .runningForeground, timeout: 180), "Safari starts")
		return safari
	}

	private func open(_ site: String, _ path: String) throws {
		let address = try XCTUnwrap(env[site])
		XCUIDevice.shared.system.open(try XCTUnwrap(URL(string: address + path)))
	}

	/// Asks the page that reads the app's storage (../../site.ts) whether it says `what`.
	private func stored(_ what: String, _ safari: XCUIApplication) throws -> Bool {
		try open("APP", "/what-is-kept.html")
		let token = safari.webViews.staticTexts
			.matching(NSPredicate(format: "label BEGINSWITH 'The token is'")).firstMatch
		try appears(token, safari, "the page tells what is kept")
		return safari.webViews.staticTexts[what].firstMatch.exists
	}

	/// Waits for an element of a page just opened, and loads the page once more where it stays blank.
	private func appears(
		_ element: XCUIElement, _ safari: XCUIApplication, _ what: String
	) throws {
		if element.waitForExistence(timeout: 60) { return }
		reload(safari)
		XCTAssertTrue(element.waitForExistence(timeout: 60), what)
	}

	/// Reloads the page with Safari's own button, and waits until it is loaded: the old page shows until then,
	/// for a minute on a slow Mac.
	private func reload(_ safari: XCUIApplication) {
		safari.buttons["ReloadButton"].firstMatch.tap()
		Thread.sleep(forTimeInterval: 3)
		let again = safari.buttons.matching(NSPredicate(format: "label == 'refresh'")).firstMatch
		_ = waitUntil(within: 120) { again.exists }
		Thread.sleep(forTimeInterval: 5)
	}

	/// Puts something made up on the clipboard, with the button `name` of a page at another address than the
	/// app's: Safari asks about it as about a text from another app.
	private func copied(_ name: String) throws -> XCUIApplication {
		let safari = try show("PAGES", "/clipboard.html")
		let button = safari.webViews.buttons[name].firstMatch
		try appears(button, safari, "the page shows")
		button.tap()
		XCTAssertTrue(
			safari.webViews.staticTexts["Copied"].firstMatch.waitForExistence(timeout: 20),
			"it is on the clipboard")
		return safari
	}

	private func pasteTile(_ safari: XCUIApplication) throws -> XCUIElement {
		let tile = safari.webViews.links["Paste"].firstMatch
		try appears(tile, safari, "Home shows its Paste tile")
		return tile
	}

	/// Gives the heading of the Files pane, where a tap does nothing but close the bubble.
	private func besideTile(_ safari: XCUIApplication) throws -> XCUICoordinate {
		let heading = safari.webViews.staticTexts
			.matching(NSPredicate(format: "label ==[c] 'files'")).firstMatch
		if !heading.exists { throw skip(safari, "found nowhere to tap beside the bubble") }
		return spot(heading)
	}

	/// Pastes with Home's tile and a tap on Safari's bubble, as fast as a person does. Finding the bubble takes
	/// longer than that, so the first one is only looked at and refused.
	private func pasteFromTile(_ safari: XCUIApplication) throws {
		let tile = try pasteTile(safari)
		let beside = try besideTile(safari)
		let place = try withoutIdleWaits {
			tile.tap()
			let place = try bubble(safari)
			beside.tap()
			return place
		}
		let cancel = safari.webViews.buttons["Cancel"].firstMatch
		XCTAssertTrue(cancel.waitForExistence(timeout: 20), "a refusal shows the field")
		cancel.tap()
		withoutIdleWaits {
			tile.tap()
			Thread.sleep(forTimeInterval: 2)
			keepPicture("bubble")
			place.tap()
		}
		Thread.sleep(forTimeInterval: 2)
		keepPicture("pasted")
	}

	/// Notes where an element is, for a tap while the bubble is open.
	private func spot(_ element: XCUIElement) -> XCUICoordinate {
		spot(x: element.frame.midX, y: element.frame.midY)
	}

	/// Gives a place on the screen to tap, whatever is there. Asked of the home screen's app: while the
	/// bubble is open the page waits for its answer, and a tap through Safari hangs looking for it.
	private func spot(x: Double, y: Double) -> XCUICoordinate {
		XCUIApplication(bundleIdentifier: "com.apple.springboard")
			.coordinate(withNormalizedOffset: CGVector(dx: 0, dy: 0))
			.withOffset(CGVector(dx: x, dy: y))
	}

	/// Finds the Paste that Safari shows over the page, in the description of all that is on the screen:
	/// the one question that is answered while the page waits. Which kind of element it is has changed
	/// between versions of iOS; the web app's own Paste is a link.
	private func bubble(_ safari: XCUIApplication) throws -> XCUICoordinate {
		// One description took a minute on iOS 27.
		let place = pasteShown(safari, within: 150)
		if place == nil { keepTree(safari) }
		return try XCTUnwrap(place, "Safari shows its Paste bubble")
	}

	private func pasteShown(_ safari: XCUIApplication, within seconds: Double) -> XCUICoordinate? {
		var place: XCUICoordinate?
		_ = waitUntil(within: seconds) {
			let line = safari.debugDescription.split(separator: "\n").first { line in
				line.contains("label: 'Paste'")
					&& ["MenuItem,", "Button,", "Cell,"].contains {
						line.trimmingCharacters(in: .whitespaces).hasPrefix($0)
					}
			}
			// Such as: MenuItem, 0x117a9f700, {{73.5, 376.0}, {70.3, 44.0}}, label: 'Paste'
			guard let line, let frame = line.range(of: "{{") else { return false }
			let numbers = line[frame.lowerBound...]
				.split { !"0123456789.-".contains($0) }.prefix(4).compactMap { Double($0) }
			if numbers.count < 4 { return false }
			place = spot(x: numbers[0] + numbers[2] / 2, y: numbers[1] + numbers[3] / 2)
			return true
		}
		return place
	}

	private func waitUntil(within seconds: Double = 30, _ met: () -> Bool) -> Bool {
		let end = Date().addingTimeInterval(seconds)
		while !met() {
			if Date() > end { return false }
			Thread.sleep(forTimeInterval: 0.3)
		}
		return true
	}

	/// Gives the error that ends a test as not tried, and keeps what was on the screen.
	private func skip(_ app: XCUIApplication, _ why: String) -> XCTSkip {
		keepTree(app)
		note(why)
		return XCTSkip(why)
	}

	private func keepPicture(_ moment: String) {
		let picture = XCUIScreen.main.screenshot().pngRepresentation
		try? picture.write(to: out("\(testName) \(moment).png"))
	}

	private func keepTree(_ app: XCUIApplication) {
		try? app.debugDescription.write(
			to: out("\(testName).tree.txt"), atomically: true, encoding: .utf8)
	}

	private func note(_ text: String) {
		try? text.write(to: out("\(testName).note.txt"), atomically: true, encoding: .utf8)
	}

	private func out(_ file: String) -> URL {
		URL(fileURLWithPath: env["OUT"] ?? NSTemporaryDirectory()).appendingPathComponent(file)
	}

	/// Cuts "-[PhoneTests testX]" down to "testX".
	private var testName: String {
		String(name.dropLast().split(separator: " ").last ?? "test")
	}
}
