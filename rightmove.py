import http.client
import json
import os
from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(__file__), '.env'))

# Rightmove sub-types that count as a flat; everything else is treated as a house
FLAT_PROPERTY_TYPES = {'apartment', 'flat', 'maisonette', 'studio', 'penthouse', 'duplex'}

class RightmovePropertySearch:
    def __init__(self):
        api_key = os.getenv('RAPIDAPI_KEY')
        if not api_key:
            raise ValueError("RAPIDAPI_KEY environment variable is not set")

        self.conn = http.client.HTTPSConnection("uk-real-estate-rightmove.p.rapidapi.com")
        self.headers = {
            'x-rapidapi-key': api_key,
            'x-rapidapi-host': "uk-real-estate-rightmove.p.rapidapi.com"
        }
        
    def get_location_identifier(self, postcode):
        """Get location identifier for a given postcode"""
        try:
            # Remove spaces from postcode for the API request
            formatted_postcode = postcode.replace(" ", "")
            self.conn.request("GET", f"/auto-complete?location={formatted_postcode}", headers=self.headers)
            res = self.conn.getresponse()
            data = res.read()
            
            json_data = json.loads(data.decode('utf-8'))
            
            if json_data['data'] and len(json_data['data']) > 0:
                return json_data['data'][0]['locationIdentifier']
            return None
        except Exception as e:
            print(f"Error getting location identifier: {str(e)}")
            return None
            
    def get_property_data(self, postcode, search_radius=0.5, added_to_site=14):
        """Get property data for a given postcode and search radius"""
        try:
            # First get the location identifier
            location_identifier = self.get_location_identifier(postcode)
            if not location_identifier:
                return None
                
            # Then get property data
            self.conn.request("GET", 
                f"/buy/property-for-sale?identifier={location_identifier}&sort_by=NewestListed&search_radius={search_radius}&added_to_site={added_to_site}", 
                headers=self.headers)
            
            res = self.conn.getresponse()
            property_sale_data = res.read()
            property_sales_json_data = json.loads(property_sale_data.decode('utf-8'))
            
            # Process the property data
            properties = []
            
            if property_sales_json_data['data'] and len(property_sales_json_data['data']) > 0:
                for property_data in property_sales_json_data['data']:
                    property_info = {
                        'price': property_data['price']['amount'],
                        'bedrooms': property_data['bedrooms'],
                        'bathrooms': property_data['bathrooms'],
                        'property_type': property_data['propertySubType']
                    }
                    properties.append(property_info)
                    
            return properties
        except Exception as e:
            print(f"Error getting property data: {str(e)}")
            return None

    def get_market_listings(self, postcode, search_radius=0.5, max_pages=5):
        """Get all current for-sale listings near a postcode, across result pages.
        Returns (properties, total_result_count), or None if the postcode isn't found."""
        try:
            location_identifier = self.get_location_identifier(postcode)
            if not location_identifier:
                return None

            properties = {}
            total_result_count = 0
            for page in range(1, max_pages + 1):
                self.conn.request("GET",
                    f"/buy/property-for-sale?identifier={location_identifier}&sort_by=NewestListed&search_radius={search_radius}&page={page}",
                    headers=self.headers)
                page_json = json.loads(self.conn.getresponse().read().decode('utf-8'))
                total_result_count = page_json.get('totalResultCount') or total_result_count

                page_data = page_json.get('data') or []
                if not page_data:
                    break

                # Featured listings can repeat across pages, so de-duplicate by listing id
                for property_data in page_data:
                    properties[property_data['id']] = {
                        'price': property_data['price']['amount'],
                        'bedrooms': property_data['bedrooms'],
                        'bathrooms': property_data['bathrooms'],
                        'property_type': property_data['propertySubType']
                    }

                if len(properties) >= total_result_count:
                    break

            return list(properties.values()), total_result_count
        except Exception as e:
            print(f"Error getting market listings: {str(e)}")
            return None

    @staticmethod
    def filter_matching(properties, bedrooms=None, house_type=None, bedrooms_or_more=False):
        """Keep listings matching bedrooms and house type ('house' or 'flat').
        With bedrooms_or_more=True, listings with at least `bedrooms` bedrooms match (e.g. '5+')."""
        matching = []
        for property_info in properties:
            if bedrooms is not None:
                listing_bedrooms = property_info['bedrooms'] or 0
                if bedrooms_or_more and listing_bedrooms < bedrooms:
                    continue
                if not bedrooms_or_more and listing_bedrooms != bedrooms:
                    continue
            if house_type:
                is_flat = (property_info['property_type'] or '').lower() in FLAT_PROPERTY_TYPES
                if (house_type == 'flat') != is_flat:
                    continue
            matching.append(property_info)
        return matching

    @staticmethod
    def price_summary(properties):
        prices = [p['price'] for p in properties if p['price']]
        return {
            'count': len(prices),
            'average_price': round(sum(prices) / len(prices)) if prices else None,
            'min_price': min(prices) if prices else None,
            'max_price': max(prices) if prices else None
        }

    def get_average_price(self, postcode, bedrooms=None, house_type=None, bedrooms_or_more=False,
                          search_radius=0.5, added_to_site=14):
        """Get the average asking price for recent listings matching bedrooms and house type"""
        properties = self.get_property_data(postcode, search_radius, added_to_site)
        if properties is None:
            return None

        matching = self.filter_matching(properties, bedrooms, house_type, bedrooms_or_more)

        return {
            'postcode': postcode,
            'bedrooms': bedrooms,
            'house_type': house_type,
            'total_listings': len(properties),
            **self.price_summary(matching),
            'properties': matching
        }

    def get_market_summary(self, postcode, bedrooms=None, house_type=None, bedrooms_or_more=False, search_radius=0.5):
        """Count everything on the market near a postcode, and price listings matching bedrooms and house type"""
        result = self.get_market_listings(postcode, search_radius)
        if result is None:
            return None
        properties, total_on_market = result

        matching = self.filter_matching(properties, bedrooms, house_type, bedrooms_or_more)

        return {
            'postcode': postcode,
            'bedrooms': bedrooms,
            'house_type': house_type,
            'search_radius': search_radius,
            'total_on_market': total_on_market,
            'all_listings': self.price_summary(properties),
            'matching_listings': self.price_summary(matching)
        }

# Example usage:
if __name__ == "__main__":
    # Create an instance of the property search
    property_search = RightmovePropertySearch()
    
    # Example search
    postcode = "BR1 5NL"  # This can be user input
    search_radius = 0.5   # This can be user input
    
    # Get property data
    properties = property_search.get_property_data(postcode, search_radius)
    
    if properties:
        print("\nProperty Information:")
        for i, property_info in enumerate(properties, 1):
            print(f"\nProperty {i}:")
            for key, value in property_info.items():
                print(f"{key.replace('_', ' ').title()}: {value}")
    else:
        print("No property data found")