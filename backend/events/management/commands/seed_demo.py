from datetime import timedelta
from decimal import Decimal
from django.core.management.base import BaseCommand
from django.utils import timezone
from events.models import Event

class Command(BaseCommand):
    help = "Create a small set of sample events for local development."

    def handle(self, *args, **options):
        start = timezone.now() + timedelta(days=10)
        samples = [
            ("Rooftop Sessions: Golden Hour", "Music", "An open air evening of warm sounds, good company, and one very good sunset.", "The Terrace House", "Mumbai", "photo-1501386761578-eac5c94b800a", 450),
            ("The Long Table Brunch Club", "Food", "A long, slow, seasonal brunch with shared plates from the neighborhood’s favorite kitchens.", "Mango & Rye Courtyard", "Bengaluru", "photo-1555939594-58d7cb561ad1", 850),
            ("Small Things, Big Art", "Art & Culture", "Meet local artists, make something with your hands, and take home a little piece of the day.", "The Paper Room", "Pune", "photo-1460661419201-fd4cecdf8a8b", 300),
            ("Sunday Miles & Coffee", "Outdoors", "An easy city walk for fresh air, friendly faces, and coffee at the finish line.", "Cubbon Park Gate", "Bengaluru", "photo-1472396961693-142e6e269027", 0),
            ("Stories After Dark", "Community", "A cozy open mic night for true stories, made-up stories, and everything between.", "The Attic Studio", "Mumbai", "photo-1516280440614-37939bbacd81", 250),
            ("Clay, Play, Repeat", "Art & Culture", "A beginner-friendly pottery session. Get a little messy and make a cup that’s completely yours.", "Sunday Clay Studio", "Hyderabad", "photo-1565193298595-6f24f7c7f5a3", 600),
            ("Vinyl & Vibes", "Music", "A relaxed evening of handpicked records, local DJs, and good company.", "The Listening Room", "Delhi", "photo-1516450360452-9312f5e86fc7", 350),
            ("The Indie Film Circle", "Art & Culture", "Watch an independent short-film selection and chat with fellow film lovers.", "Lightbox Cinema", "Pune", "photo-1489599849927-2ee91cede3ba", 400),
            ("Sunrise Yoga by the Lake", "Wellness", "Start the day with a gentle outdoor yoga flow beside the water.", "Ulsoor Lake Garden", "Bengaluru", "photo-1506126613408-eca07ce68773", 200),
            ("Night Market Supper Club", "Food", "Explore local flavors and meet new people at a lively shared-table supper.", "Bapu Bazaar Courtyard", "Jaipur", "photo-1517248135467-4c7edcad34c4", 700),
            ("Coastline Clean-up & Chai", "Outdoors", "Give the beach a little care, then wind down with chai and conversation.", "Besant Nagar Beach", "Chennai", "photo-1507525428034-b723cf961d3e", 0),
            ("Sketchbook Social", "Art & Culture", "Bring a sketchbook or borrow supplies for an easy, social drawing session.", "The Courtyard Atelier", "Ahmedabad", "photo-1513364776144-60967b0f800f", 250),
        ]
        for index, (title, category, description, venue, city, image, price) in enumerate(samples):
            event_start = start + timedelta(days=index * 3)
            event, created = Event.objects.get_or_create(
                title=title,
                defaults={
                    "category": category, "description": description, "venue": venue, "city": city,
                    "image_url": f"https://images.unsplash.com/{image}?auto=format&fit=crop&w=1000&q=85",
                    "starts_at": event_start, "ends_at": event_start + timedelta(hours=3),
                    "capacity": 80, "price": Decimal(price), "is_published": True,
                },
            )
            self.stdout.write(f"{'Created' if created else 'Kept'}: {event.title}")
