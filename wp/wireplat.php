<?php
/**
 * Plugin Name:       Wireplat
 * Plugin URI:        https://github.com/signaltrek/wireplat
 * Description:       An HF antenna planner that runs NEC-2 in the visitor's browser. Put [wireplat] on a page.
 * Version:           @VERSION@
 * Requires at least: 6.3
 * Requires PHP:      7.4
 * Author:            W5KV
 * License:           GPL-3.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-3.0.html
 *
 * This file only prints a placeholder and loads static files on the page that holds the shortcode.
 * The one thing on other pages is a line of CSS that puts the icon beside a menu item with the class nav-wireplat.
 * It adds no settings, tables, options, REST routes or scheduled jobs, and it never receives a visitor's data.
 */

defined( 'ABSPATH' ) || exit;

const WIREPLAT_VERSION = '@VERSION@';

/** Prints the placeholder that a script fills in. Only the first one on a page is used. */
function wireplat_block( $kind, $script, $atts ) {
	static $done = array();
	if ( isset( $done[ $kind ] ) ) {
		return '';
	}
	$done[ $kind ] = true;
	$theme         = in_array( $atts['theme'], array( 'light', 'dark' ), true ) ? $atts['theme'] : 'auto';
	wp_enqueue_script( 'wireplat-' . $kind, plugins_url( 'app/' . $script, __FILE__ ), array(), WIREPLAT_VERSION, array( 'strategy' => 'defer', 'in_footer' => true ) );
	return sprintf(
		'<div class="wireplat-%1$s alignfull" data-base="%2$s" data-theme="%3$s"><p style="max-width:40em;margin:2em auto;padding:0 1em">%4$s</p></div>',
		esc_attr( $kind ),
		esc_url( plugins_url( 'app/', __FILE__ ) ),
		esc_attr( $theme ),
		esc_html( 'Wireplat is loading. It needs JavaScript, because every calculation runs in your browser.' )
	);
}

/** [wireplat] and [wireplat theme="light|dark"]. Add public="yes" when search engines may list the page. */
function wireplat_shortcode( $atts ) {
	return wireplat_block( 'app', 'app.js', shortcode_atts( array( 'theme' => 'auto', 'public' => 'no' ), $atts, 'wireplat' ) );
}
add_shortcode( 'wireplat', 'wireplat_shortcode' );

/** [wireplat_check] tests the hosting and the visitor's device. */
function wireplat_check_shortcode( $atts ) {
	return wireplat_block( 'check', 'check.js', shortcode_atts( array( 'theme' => 'auto' ), $atts, 'wireplat_check' ) );
}
add_shortcode( 'wireplat_check', 'wireplat_check_shortcode' );

/** The icon beside a menu item with the class nav-wireplat. */
function wireplat_menu_icon() {
	wp_register_style( 'wireplat-nav', false, array(), WIREPLAT_VERSION );
	wp_enqueue_style( 'wireplat-nav' );
	wp_add_inline_style(
		'wireplat-nav',
		'.nav-wireplat .wp-block-navigation-item__content{white-space:nowrap}.nav-wireplat .wp-block-navigation-item__content::before{content:"";display:inline-block;width:1.2em;height:1.2em;margin-right:.35em;vertical-align:-.22em;background:url("' . esc_url_raw( plugins_url( 'app/icon.webp', __FILE__ ) ) . '") center/contain no-repeat}'
	);
}
add_action( 'wp_enqueue_scripts', 'wireplat_menu_icon' );

/** While testing, ask search engines to leave the page out. */
function wireplat_robots( $robots ) {
	$post = is_singular() ? get_post() : null;
	if ( ! $post ) {
		return $robots;
	}
	$text = $post->post_content;
	if ( has_shortcode( $text, 'wireplat_check' ) || ( has_shortcode( $text, 'wireplat' ) && ! preg_match( '/\[wireplat\b[^\]]*\bpublic=["\']?yes/', $text ) ) ) {
		$robots['noindex'] = true;
	}
	return $robots;
}
add_filter( 'wp_robots', 'wireplat_robots' );
