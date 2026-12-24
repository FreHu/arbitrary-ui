import Foundation
import ObjectiveC

/// Runs `body` without XCUITest's wait for an app to be idle before and after each touch. While Safari's
/// Paste bubble is open its page never is, so every tap came a minute late, and Safari gave up on the
/// page: a person taps within seconds. The class and its methods are XCUITest's own, as Appium's
/// WebDriverAgent replaces them (XCUIApplicationProcess+FBQuiescence.m). Where a version of Xcode has none
/// of them, the taps are late again and nothing else changes.
@MainActor
func withoutIdleWaits<T>(_ body: () throws -> T) rethrows -> T {
	var replaced: [(Method, IMP)] = []
	var count: UInt32 = 0
	if let type = NSClassFromString("XCUIApplicationProcess"),
		let methods = class_copyMethodList(type, &count)
	{
		let idle: @convention(block) (AnyObject) -> Bool = { _ in true }
		for i in 0..<Int(count)
		where NSStringFromSelector(method_getName(methods[i])).hasPrefix("waitForQuiescence") {
			let was = method_setImplementation(methods[i], imp_implementationWithBlock(idle))
			replaced.append((methods[i], was))
		}
		free(methods)
	}
	defer { for (method, was) in replaced { method_setImplementation(method, was) } }
	return try body()
}
